import { apiRequest } from '@/services/api-client';
import type { SyncEventData } from '@/services/device-sync';
import type { ProgressEvent } from '@/context/progress-context';
import { AreaSync, uploadInBatches, type AreaAdapter, type SyncOp } from './engine';
import { field, newer, type Store } from './common';

/**
 * The progress log on the server (`/academic/progress/events`): append-only,
 * idempotent by the phone's `ev_…` ids. Docs: backend
 * `docs/integration/RESEARCH_PROGRESS_API.md` (not deployed yet: until it is,
 * the catch-up answers 404 and the phone stays local-only, keeping its events
 * to send later).
 *
 * Outbox keys: `progress:events` with args `{ ids }` (events to send), and
 * `progress:clear` ("Clear my progress" on every device). Clearing replaces
 * any events still waiting.
 *
 * A clear on any device shows up as `op: "reset"` in the sync event and as a
 * newer `reset_at` in the catch-up; either one clears the local log up to
 * that time.
 */

export const progressSync = new AreaSync('progress');
progressSync.listen();

export const PROGRESS_EVENTS_KEY = 'progress:events';
export const PROGRESS_CLEAR_KEY = 'progress:clear';
const CAP = 3000;

interface ServerProgressEvent {
  id: string;
  client_id: string | null;
  type: ProgressEvent['type'];
  at: string;
  course_id?: string;
  course_code?: string;
  concept?: string;
  correct?: boolean;
  source_id?: string;
  source_kind?: ProgressEvent['sourceKind'];
  minutes?: number;
  label?: string;
}

export function fromServerEvent(e: ServerProgressEvent): ProgressEvent {
  return {
    id: e.client_id ?? e.id,
    at: e.at,
    type: e.type,
    ...(e.course_id ? { courseId: e.course_id } : {}),
    ...(e.course_code ? { courseCode: e.course_code } : {}),
    ...(e.concept ? { concept: e.concept } : {}),
    ...(typeof e.correct === 'boolean' ? { correct: e.correct } : {}),
    ...(e.source_id ? { sourceId: e.source_id } : {}),
    ...(e.source_kind ? { sourceKind: e.source_kind } : {}),
    ...(typeof e.minutes === 'number' ? { minutes: e.minutes } : {}),
    ...(e.label ? { label: e.label } : {}),
  };
}

/** Drop what happened before a clear. */
export function clearBefore(events: ProgressEvent[], resetAt: string): ProgressEvent[] {
  const t = Date.parse(resetAt);
  return Number.isNaN(t) ? [] : events.filter((e) => Date.parse(e.at) > t);
}

/** Add events from the server that the phone doesn't have, oldest first, newest 3000 kept. */
export function mergeEvents(local: ProgressEvent[], incoming: ProgressEvent[]): ProgressEvent[] {
  if (!incoming.length) return local;
  const have = new Set(local.map((e) => e.id));
  const add = incoming.filter((e) => !have.has(e.id));
  if (!add.length) return local;
  return [...local, ...add].sort((a, b) => a.at.localeCompare(b.at)).slice(-CAP);
}

export function createProgressAdapter(store: Store<ProgressEvent[]>): AreaAdapter {
  return {
    async catchUp(cursor, { meta }) {
      const incoming: ProgressEvent[] = [];
      let page: string | undefined;
      let serverTime: string | undefined;
      let resetAt: string | null | undefined;
      do {
        const res = await apiRequest('/academic/progress/events', {
          query: { ...(cursor ? { updated_since: cursor } : {}), limit: '1000', cursor: page },
        });
        incoming.push(...(field<ServerProgressEvent[]>(res, 'events') ?? []).map(fromServerEvent));
        page = field<string | null>(res, 'next_cursor') ?? undefined;
        serverTime = field<string>(res, 'server_time') ?? serverTime;
        resetAt = field<string | null>(res, 'reset_at') ?? resetAt;
      } while (page);

      // Cleared on some device since we last looked: clear here too.
      const cleared = !!resetAt && newer(meta.resetAt, resetAt) === resetAt && resetAt !== meta.resetAt;
      if (cleared) meta.resetAt = resetAt;
      if (cleared || incoming.length) {
        store.set((events) => mergeEvents(cleared ? clearBefore(events, resetAt!) : events, incoming));
      }
      return serverTime ?? cursor;
    },

    async upload() {
      // The log itself; events are idempotent by id, so a retried batch is harmless.
      await uploadInBatches(store.get(), 200, (batch) =>
        apiRequest('/academic/progress/events', { method: 'POST', body: { events: batch }, timeoutMs: 60_000 })
      );
    },

    async push(op: SyncOp) {
      if (op.key === PROGRESS_CLEAR_KEY) {
        await apiRequest('/academic/progress/events', { method: 'DELETE' });
        return;
      }
      const ids = new Set<string>(op.args?.ids ?? []);
      const events = store.get().filter((e) => ids.has(e.id));
      await uploadInBatches(events, 200, (batch) => apiRequest('/academic/progress/events', { method: 'POST', body: { events: batch } }));
    },

    onEvent(data: SyncEventData, meta) {
      if (data.op !== 'reset') return;
      // Cleared on another device: clear now; the catch-up that follows brings anything newer.
      const at = data.at ?? new Date().toISOString();
      meta.resetAt = newer(meta.resetAt, at);
      store.set((events) => clearBefore(events, at));
    },
  };
}
