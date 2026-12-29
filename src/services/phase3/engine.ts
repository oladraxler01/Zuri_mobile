import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState } from 'react-native';
import { ApiError, currentUser, isRefused, onAuthChange } from '@/services/api-client';
import { onRemoteChange, type ServerArea, type SyncEventData } from '@/services/device-sync';
import { claimLocalData, localDataOwner, onOwnerClaimed } from '@/utils/account-owner';
import { onReset } from '@/utils/reset';

/** Areas the engine syncs: the Phase 3 server areas, plus the profile (which the phone announces itself). */
export type EngineArea = ServerArea | 'profile';

/**
 * Phase 3: the phone's chats, planner, feed state, research and progress live
 * on the server, with the phone's store kept as an offline cache.
 *
 * One AreaSync per area does the same three things each time it runs
 * (start-up, sign-in, reconnect, a `<area>.changed` event from another device,
 * a local write, coming back online):
 *
 * 1. Catch up: `GET …?updated_since=<cursor>` and merge into the local store.
 *    Items with local writes still waiting keep the local copy. A 404 here
 *    means the area isn't on the server yet (research and progress before
 *    their deploy): the phone stays local-only and tries again next time.
 * 2. Upload once per account per device: the whole local store, in batches.
 *    `zuri.phase3.<area>.uploaded.<userId>` is set only when every batch
 *    succeeded; otherwise it runs again next time (the server skips items it
 *    already has, by the phone's own ids).
 * 3. Replay the outbox: local writes, one entry per item (key), pushed with
 *    the item's current local state. Offline or a server error: kept for
 *    later. 409: the server's copy is taken.
 *
 * Nothing is sent until the signed-in account owns the phone's data
 * (`lexi.owner.v1`), so a new account never uploads the previous account's
 * data. The outbox and cursor are kept per account.
 */

/** One waiting local write. Entries with the same key are merged. */
export interface SyncOp {
  key: string;
  args?: Record<string, any>;
}

interface StoredOp extends SyncOp {
  /** bumped when a newer write for the same key is merged in */
  rev: number;
  tries?: number;
}

export interface CatchUpContext {
  /** Keys with local writes waiting: keep the local copy of these items. Read it after the answer has arrived: more may be waiting by then. */
  readonly pending: Set<string>;
  /** per-area values kept with the cursor (e.g. progress reset_at) */
  meta: Record<string, any>;
}

export interface AreaAdapter {
  /** Fetch changes since `cursor` (undefined = everything), merge them, and return the next cursor. */
  catchUp(cursor: string | undefined, ctx: CatchUpContext): Promise<string | undefined>;
  /** Upload the local store. Throw if any batch failed. */
  upload(): Promise<void>;
  /** Push the current local state of `op.key`. Throw ApiError on failure. */
  push(op: SyncOp): Promise<void>;
  /** A push got 409 (conflict, or deleted elsewhere): take the server's copy. */
  onConflict?(op: SyncOp, err: ApiError): void;
  /** A server event for this area from another device (before the catch-up runs). */
  onEvent?(data: SyncEventData, meta: Record<string, any>): void;
}

interface AreaState {
  cursor?: string;
  meta: Record<string, any>;
  outbox: StoredOp[];
}

export interface EngineDeps {
  userId(): string | undefined;
  owner(): Promise<string | null>;
  claim(userId: string): Promise<unknown>;
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeKeys(prefix: string): Promise<void>;
}

export const defaultDeps: EngineDeps = {
  userId: () => currentUser()?.id,
  owner: () => localDataOwner(),
  claim: (id) => claimLocalData(id),
  getItem: (k) => AsyncStorage.getItem(k),
  setItem: (k, v) => AsyncStorage.setItem(k, v),
  removeKeys: async (prefix) => {
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(prefix));
    if (keys.length) await AsyncStorage.multiRemove(keys);
  },
};

export const uploadedKey = (area: EngineArea, userId: string) => `zuri.phase3.${area}.uploaded.${userId}`;
export const stateKey = (area: EngineArea, userId: string) => `zuri.phase3.${area}.state.${userId}`;

/** Send `items` in batches of `size`, one after another. Throws on the first failure. */
export async function uploadInBatches<T>(items: T[], size: number, send: (batch: T[]) => Promise<unknown>): Promise<void> {
  for (let i = 0; i < items.length; i += size) {
    await send(items.slice(i, i + size));
  }
}

export const isNotFound = (e: unknown) => e instanceof ApiError && e.status === 404;
export const isConflict = (e: unknown) => e instanceof ApiError && e.status === 409;

/** Offline, signed out, server busy or broken: keep the write and try later. */
function isRetryable(e: unknown): boolean {
  return e instanceof ApiError && !isRefused(e); // anything else is a bug, not the network: dropped after MAX_TRIES
}

/** Zuri being down doesn't end the live connection or change "online", so nothing else would start it again. */
const TRY_AGAIN_MS = 60_000;

/** A write that keeps failing for a reason retrying can't fix is dropped after this many tries. */
const MAX_TRIES = 8;

export type AreaStatus = 'idle' | 'local-only' | 'synced' | 'error';

/** Tells the sync banner when any area's status or waiting writes change. */
const statusListeners = new Set<() => void>();
export function onSyncStatusChange(listener: () => void): () => void {
  statusListeners.add(listener);
  return () => {
    statusListeners.delete(listener);
  };
}
function notifyStatus() {
  statusListeners.forEach((listener) => {
    try {
      listener();
    } catch {
      // a listener's bug never stops the sync
    }
  });
}

export class AreaSync {
  private adapter?: AreaAdapter;
  private userId?: string;
  private state: AreaState = { meta: {}, outbox: [] };
  private uploaded = false;
  private loading?: Promise<void>;
  private running?: Promise<void>;
  private again = false;
  private timer?: ReturnType<typeof setTimeout>;
  /** ops enqueued before this account's saved outbox was read */
  private early: SyncOp[] = [];
  status: AreaStatus = 'idle';

  constructor(
    readonly area: EngineArea,
    private deps: EngineDeps = defaultDeps
  ) {}

  /** Subscribe to sign-in, account claims, server events and "Delete all my data". Call once. */
  listen(): () => void {
    const offs = [
      onAuthChange(() => this.schedule(0)),
      onOwnerClaimed(() => this.schedule(0)),
      onRemoteChange(this.area, (data) => {
        if (data) this.adapter?.onEvent?.(data, this.state.meta);
        this.schedule(0);
      }),
      onReset(() => {
        this.clear();
      }),
    ];
    // Sync the moment the app comes back to the front, without relying on the
    // live connection or on the student doing anything.
    const appState = AppState.addEventListener?.('change', (next) => {
      if (next === 'active') this.schedule(0);
    });
    if (appState) offs.push(() => appState.remove());
    return () => offs.forEach((off) => off());
  }

  /** The provider hands over its store once it has read it from the phone. */
  attach(adapter: AreaAdapter): () => void {
    this.adapter = adapter;
    this.schedule(0);
    return () => {
      if (this.adapter === adapter) this.adapter = undefined;
    };
  }

  /** Record a local write; it's pushed on the next run (soon, or when back online). */
  enqueue(op: SyncOp, opts: { supersedes?: string[] } = {}): void {
    if (opts.supersedes?.length) this.drop(opts.supersedes);
    if (!this.userId || this.loading) {
      this.early.push(op);
      notifyStatus();
      this.schedule();
      return;
    }
    this.merge(op);
    this.persist();
    this.schedule();
  }

  /** How many local writes are waiting to reach the server. */
  pendingCount(): number {
    return this.state.outbox.length + this.early.length;
  }

  private setStatus(next: AreaStatus) {
    this.status = next;
    notifyStatus();
  }

  /** Keys with writes waiting. */
  pendingKeys(): Set<string> {
    return new Set([...this.state.outbox.map((o) => o.key), ...this.early.map((o) => o.key)]);
  }

  /** Item ids (`args.ids`) waiting under one key. */
  pendingIds(key: string): Set<string> {
    const ids = [...this.state.outbox, ...this.early].filter((o) => o.key === key).flatMap((o) => o.args?.ids ?? []);
    return new Set(ids);
  }

  /** Run soon (coalesces bursts of writes). */
  schedule(delayMs = 500): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = undefined;
      this.sync().catch((e) => console.warn(`[phase3:${this.area}] sync failed`, e));
    }, delayMs);
  }

  /** Cancel a scheduled run (tests). */
  cancelScheduled(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
  }

  /** Catch up, upload once, replay the outbox. Runs one at a time. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        await this.once();
      } while (this.again);
    })().finally(() => {
      this.running = undefined;
      if (this.status === 'error' && !this.timer && this.deps.userId()) this.schedule(TRY_AGAIN_MS);
    });
    return this.running;
  }

  private merge(op: SyncOp) {
    const existing = this.state.outbox.find((o) => o.key === op.key);
    if (!existing) {
      this.state.outbox.push({ ...op, rev: 0 });
      return;
    }
    const ids =
      Array.isArray(existing.args?.ids) || Array.isArray(op.args?.ids)
        ? Array.from(new Set([...(existing.args?.ids ?? []), ...(op.args?.ids ?? [])]))
        : undefined;
    existing.args = { ...existing.args, ...op.args, ...(ids ? { ids } : {}) };
    existing.rev += 1;
    existing.tries = 0;
  }

  private drop(keys: string[]) {
    const gone = new Set(keys);
    this.state.outbox = this.state.outbox.filter((o) => !gone.has(o.key));
    this.early = this.early.filter((o) => !gone.has(o.key));
  }

  private persist() {
    notifyStatus();
    if (!this.userId) return;
    this.deps.setItem(stateKey(this.area, this.userId), JSON.stringify(this.state)).catch(() => {});
  }

  private clear() {
    this.state = { meta: {}, outbox: [] };
    this.early = [];
    this.userId = undefined;
    this.uploaded = false;
    this.setStatus('idle');
    // Pending writes and cursors go; the "uploaded" flags stay (there's nothing left to upload).
    this.deps.removeKeys(`zuri.phase3.${this.area}.state.`).catch(() => {});
  }

  private async load(userId: string) {
    if (this.userId === userId && !this.loading) return;
    if (this.loading) return this.loading;
    this.loading = (async () => {
      const [raw, flag] = await Promise.all([
        this.deps.getItem(stateKey(this.area, userId)),
        this.deps.getItem(uploadedKey(this.area, userId)),
      ]);
      let saved: AreaState = { meta: {}, outbox: [] };
      try {
        if (raw) saved = { meta: {}, outbox: [], ...JSON.parse(raw) };
      } catch {
        // unreadable: start over (the server skips what it already has)
      }
      this.state = saved;
      this.uploaded = flag === '1';
      this.userId = userId;
    })().finally(() => {
      this.loading = undefined;
    });
    await this.loading;
    const early = this.early;
    this.early = [];
    early.forEach((op) => this.merge(op));
    if (early.length) this.persist();
  }

  private async once() {
    const adapter = this.adapter;
    const userId = this.deps.userId();
    if (!adapter) return;
    if (!userId) {
      // Signed out (often without knowing: the sign-in ran out). Keep what they do for when they are back.
      const last = await this.deps.owner();
      if (last && this.early.length) await this.load(last);
      return;
    }

    // Only the account that owns the phone's data may send it.
    const owner = await this.deps.owner();
    if (owner === null) await this.deps.claim(userId); // no recorded owner: older installs, or data just cleared
    else if (owner !== userId) return; // another account's data, about to be cleared; runs again after the claim
    if (this.deps.userId() !== userId) return;
    await this.load(userId);

    // 1. Catch up (this also shows whether the area exists on the server yet).
    try {
      // What waits is looked up when it's asked for: something changed or deleted while the list was on its way
      // would otherwise be put back as it was.
      const waiting = () => this.pendingKeys();
      const next = await adapter.catchUp(this.state.cursor, {
        get pending() {
          return waiting();
        },
        meta: this.state.meta,
      });
      if (this.userId !== userId) return;
      if (next) this.state.cursor = next;
      this.persist();
    } catch (e) {
      this.setStatus(isNotFound(e) ? 'local-only' : 'error');
      if (!isNotFound(e)) console.warn(`[phase3:${this.area}] catch-up failed`, e);
      return;
    }

    // 2. One-time upload.
    if (!this.uploaded) {
      try {
        await adapter.upload();
      } catch (e) {
        this.setStatus(isNotFound(e) ? 'local-only' : 'error');
        console.warn(`[phase3:${this.area}] upload failed; will retry`, e);
        return;
      }
      if (this.userId !== userId) return;
      this.uploaded = true;
      await this.deps.setItem(uploadedKey(this.area, userId), '1').catch(() => {});
    }

    // 3. Replay local writes.
    await this.replay(adapter, userId);
  }

  private async replay(adapter: AreaAdapter, userId: string) {
    while (this.state.outbox.length && this.userId === userId) {
      const op = this.state.outbox[0];
      const rev = op.rev;
      try {
        await adapter.push({ key: op.key, args: op.args });
      } catch (e) {
        if (isRetryable(e)) {
          this.setStatus('error');
          this.persist();
          return; // try again next run
        }
        if (isConflict(e)) {
          adapter.onConflict?.({ key: op.key, args: op.args }, e as ApiError);
        } else if (!(e instanceof ApiError) && (op.tries = (op.tries ?? 0) + 1) < MAX_TRIES) {
          console.warn(`[phase3:${this.area}] write failed; will retry`, op.key, e);
          this.persist();
          return;
        } else {
          // A 4xx other than 409 (or a repeated bug): retrying can't fix it.
          console.warn(`[phase3:${this.area}] dropping a write the server refused`, op.key, e);
        }
      }
      // A newer write for the same item arrived while this one was sent: send again.
      if (this.state.outbox[0] === op && op.rev === rev) this.state.outbox.shift();
      this.persist();
    }
    this.setStatus('synced');
  }
}
