import { ApiError } from '@/services/api-client';
import { AreaSync, uploadedKey, uploadInBatches, type AreaAdapter, type EngineDeps, type SyncOp } from '../engine';

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));

// Every AreaSync made here, so scheduled runs can be cancelled after each test.
const made: AreaSync[] = [];
const RealAreaSync = AreaSync;
beforeEach(() => jest.spyOn(console, 'warn').mockImplementation(() => {}));
afterEach(() => {
  made.splice(0).forEach((s) => s.cancelScheduled());
  jest.restoreAllMocks();
});
function track<T extends AreaSync>(s: T): T {
  made.push(s);
  return s;
}

const notFound = () => new ApiError('server', 'Not found', { status: 404 });
const offline = () => new ApiError('network', 'No connection');

function fakeDeps(init: { user?: string; owner?: string | null } = {}) {
  const store = new Map<string, string>();
  const state = { user: init.user ?? 'u1', owner: init.owner === undefined ? init.user ?? 'u1' : init.owner };
  const deps: EngineDeps = {
    userId: () => state.user || undefined,
    owner: async () => state.owner,
    claim: jest.fn(async (id: string) => {
      state.owner = id;
    }),
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => {
      store.set(k, v);
    },
    removeKeys: async (prefix) => {
      [...store.keys()].filter((k) => k.startsWith(prefix)).forEach((k) => store.delete(k));
    },
  };
  return { deps, store, state };
}

function fakeAdapter(over: Partial<AreaAdapter> = {}) {
  const pushed: SyncOp[] = [];
  const adapter: AreaAdapter = {
    catchUp: jest.fn(async () => '2026-12-03T10:00:00Z'),
    upload: jest.fn(async () => {}),
    push: jest.fn(async (op) => {
      pushed.push(op);
    }),
    onConflict: jest.fn(),
    ...over,
  };
  return { adapter, pushed };
}

describe('uploadInBatches', () => {
  it('sends every batch in order and stops at the first failure', async () => {
    const sent: number[][] = [];
    await uploadInBatches([1, 2, 3, 4, 5], 2, async (b) => sent.push(b));
    expect(sent).toEqual([[1, 2], [3, 4], [5]]);

    const tried: number[][] = [];
    await expect(
      uploadInBatches([1, 2, 3, 4, 5], 2, async (b) => {
        tried.push(b);
        if (b[0] === 3) throw offline();
      })
    ).rejects.toBeInstanceOf(ApiError);
    expect(tried).toEqual([[1, 2], [3, 4]]);
  });
});

describe('AreaSync: one-time upload', () => {
  it('uploads once, after the first catch-up, and sets the per-account flag', async () => {
    const { deps, store } = fakeDeps();
    const { adapter } = fakeAdapter();
    const sync = track(new RealAreaSync('planner', deps));
    sync.attach(adapter);
    await sync.sync();
    expect(adapter.catchUp).toHaveBeenCalledWith(undefined, expect.anything());
    expect(adapter.upload).toHaveBeenCalledTimes(1);
    expect(store.get(uploadedKey('planner', 'u1'))).toBe('1');

    await sync.sync();
    expect(adapter.upload).toHaveBeenCalledTimes(1); // not again
    expect(adapter.catchUp).toHaveBeenLastCalledWith('2026-12-03T10:00:00Z', expect.anything()); // from the cursor
  });

  it('does not set the flag when a batch fails, and retries next time', async () => {
    const { deps, store } = fakeDeps();
    const upload = jest.fn().mockRejectedValueOnce(offline()).mockResolvedValueOnce(undefined);
    const { adapter } = fakeAdapter({ upload });
    const sync = track(new RealAreaSync('conversations', deps));
    sync.attach(adapter);
    await sync.sync();
    expect(store.get(uploadedKey('conversations', 'u1'))).toBeUndefined();
    await sync.sync();
    expect(upload).toHaveBeenCalledTimes(2);
    expect(store.get(uploadedKey('conversations', 'u1'))).toBe('1');
  });

  it("never sends another account's data: waits until the signed-in account owns the phone", async () => {
    const { deps, state, store } = fakeDeps({ user: 'u2', owner: 'u1' });
    const { adapter } = fakeAdapter();
    const sync = track(new RealAreaSync('feed', deps));
    sync.attach(adapter);
    await sync.sync();
    expect(adapter.catchUp).not.toHaveBeenCalled();
    expect(adapter.upload).not.toHaveBeenCalled();

    state.owner = 'u2'; // claimLocalData cleared u1's data and recorded u2
    await sync.sync();
    expect(adapter.upload).toHaveBeenCalledTimes(1);
    expect(store.get(uploadedKey('feed', 'u2'))).toBe('1');
    expect(store.get(uploadedKey('feed', 'u1'))).toBeUndefined();
  });

  it('claims data with no recorded owner (older installs) for the signed-in account', async () => {
    const { deps } = fakeDeps({ user: 'u1', owner: null });
    const { adapter } = fakeAdapter();
    const sync = track(new RealAreaSync('progress', deps));
    sync.attach(adapter);
    await sync.sync();
    expect(deps.claim).toHaveBeenCalledWith('u1');
    expect(adapter.upload).toHaveBeenCalled();
  });

  it('keeps the uploaded flag per account', async () => {
    const { deps, state, store } = fakeDeps();
    const { adapter } = fakeAdapter();
    const sync = track(new RealAreaSync('research', deps));
    sync.attach(adapter);
    await sync.sync();
    state.user = 'u3';
    state.owner = 'u3';
    await sync.sync();
    expect(adapter.upload).toHaveBeenCalledTimes(2);
    expect(store.get(uploadedKey('research', 'u3'))).toBe('1');
  });

  it('signed out: sends nothing, keeps what they did through a restart, and sends it once they are back', async () => {
    const { deps, state } = fakeDeps();
    state.user = '';
    const { adapter } = fakeAdapter();
    const sync = track(new RealAreaSync('planner', deps));
    sync.attach(adapter);
    sync.enqueue({ key: 'as:a_1' });
    await sync.sync();
    expect(adapter.catchUp).not.toHaveBeenCalled();
    expect([...sync.pendingKeys()]).toEqual(['as:a_1']);

    const { adapter: later, pushed } = fakeAdapter();
    const reopened = track(new RealAreaSync('planner', deps));
    state.user = 'u1';
    reopened.attach(later);
    await reopened.sync();
    expect(pushed.map((p) => p.key)).toEqual(['as:a_1']);
  });
});

describe('AreaSync: area not on the server yet (404)', () => {
  it('stays local-only, keeps writes, and uploads once the area exists', async () => {
    const { deps, store } = fakeDeps();
    const catchUp = jest.fn().mockRejectedValueOnce(notFound()).mockResolvedValue('t1');
    const { adapter, pushed } = fakeAdapter({ catchUp });
    const sync = track(new RealAreaSync('research', deps));
    sync.attach(adapter);
    sync.enqueue({ key: 'rp:rp_1' });
    await sync.sync();
    expect(sync.status).toBe('local-only');
    expect(adapter.upload).not.toHaveBeenCalled();
    expect(pushed).toEqual([]);
    expect(sync.pendingKeys()).toEqual(new Set(['rp:rp_1']));

    await sync.sync(); // deployed now
    expect(adapter.upload).toHaveBeenCalledTimes(1);
    expect(pushed.map((o) => o.key)).toEqual(['rp:rp_1']);
    expect(store.get(uploadedKey('research', 'u1'))).toBe('1');
  });

  it('a 404 on the upload also means local-only, and the flag stays unset', async () => {
    const { deps, store } = fakeDeps();
    const { adapter } = fakeAdapter({ upload: jest.fn().mockRejectedValue(notFound()) });
    const sync = track(new RealAreaSync('progress', deps));
    sync.attach(adapter);
    await sync.sync();
    expect(sync.status).toBe('local-only');
    expect(store.get(uploadedKey('progress', 'u1'))).toBeUndefined();
  });
});

describe('AreaSync: the outbox', () => {
  async function ready(over: Partial<AreaAdapter> = {}) {
    const f = fakeDeps();
    const a = fakeAdapter(over);
    const sync = track(new RealAreaSync('planner', f.deps));
    sync.attach(a.adapter);
    await sync.sync(); // uploaded
    return { ...f, ...a, sync };
  }

  it('merges writes to the same item and keeps their order', async () => {
    const { sync, pushed } = await ready();
    sync.enqueue({ key: 'as:a', args: {} });
    sync.enqueue({ key: 'as:b', args: {} });
    sync.enqueue({ key: 'as:a', args: { edited: true } });
    sync.enqueue({ key: 'feed', args: { ids: ['x'] } });
    sync.enqueue({ key: 'feed', args: { ids: ['y', 'x'] } });
    await sync.sync();
    expect(pushed).toEqual([
      { key: 'as:a', args: { edited: true } },
      { key: 'as:b', args: {} },
      { key: 'feed', args: { ids: ['x', 'y'] } },
    ]);
    expect(sync.pendingKeys().size).toBe(0);
  });

  it('keeps writes when offline and sends them later', async () => {
    const push = jest.fn().mockRejectedValueOnce(offline()).mockResolvedValue(undefined);
    const { sync } = await ready({ push });
    sync.enqueue({ key: 'as:a' });
    await sync.sync();
    expect(sync.pendingKeys()).toEqual(new Set(['as:a']));
    await sync.sync();
    expect(push).toHaveBeenCalledTimes(2);
    expect(sync.pendingKeys().size).toBe(0);
  });

  it('a 409 hands the server copy to the area and drops the write', async () => {
    const conflict = new ApiError('server', 'Changed', { status: 409, code: 'conflict', body: { detail: { current: { id: 'x' } } } });
    const { sync, adapter } = await ready({ push: jest.fn().mockRejectedValue(conflict) });
    sync.enqueue({ key: 'as:a', args: { edited: true } });
    await sync.sync();
    expect(adapter.onConflict).toHaveBeenCalledWith({ key: 'as:a', args: { edited: true } }, conflict);
    expect(sync.pendingKeys().size).toBe(0);
  });

  it('drops a write the server refuses (422) and carries on', async () => {
    const push = jest.fn().mockRejectedValueOnce(new ApiError('server', 'bad', { status: 422 })).mockResolvedValue(undefined);
    const { sync } = await ready({ push });
    sync.enqueue({ key: 'as:bad' });
    sync.enqueue({ key: 'as:good' });
    await sync.sync();
    expect(push).toHaveBeenCalledTimes(2);
    expect(sync.pendingKeys().size).toBe(0);
  });

  it('sends again when the item changed while it was being sent', async () => {
    let sync!: AreaSync;
    let first = true;
    const push = jest.fn(async () => {
      if (first) {
        first = false;
        sync.enqueue({ key: 'as:a', args: { edited: true } });
      }
    });
    ({ sync } = await ready({ push }));
    sync.enqueue({ key: 'as:a' });
    await sync.sync();
    expect(push).toHaveBeenCalledTimes(2);
    expect(sync.pendingKeys().size).toBe(0);
  });

  it('supersedes: a clear drops events still waiting', async () => {
    const { sync, pushed } = await ready();
    sync.enqueue({ key: 'progress:events', args: { ids: ['ev_1'] } });
    sync.enqueue({ key: 'progress:clear' }, { supersedes: ['progress:events'] });
    sync.enqueue({ key: 'progress:events', args: { ids: ['ev_2'] } });
    await sync.sync();
    expect(pushed).toEqual([{ key: 'progress:clear' }, { key: 'progress:events', args: { ids: ['ev_2'] } }]);
  });

  it('local writes are passed to the catch-up as pending, so the local copy wins', async () => {
    const { deps } = fakeDeps();
    const seen: Set<string>[] = [];
    const { adapter } = fakeAdapter({
      catchUp: jest.fn(async (_c, ctx) => {
        seen.push(new Set(ctx.pending));
        return 't';
      }),
      push: jest.fn().mockRejectedValue(offline()),
    });
    const sync = track(new RealAreaSync('planner', deps));
    sync.attach(adapter);
    sync.enqueue({ key: 'as:a' });
    await sync.sync();
    await sync.sync();
    expect(seen[1]).toEqual(new Set(['as:a']));
  });

  it('keeps the outbox per account across restarts', async () => {
    const { deps, store } = fakeDeps();
    const { adapter } = fakeAdapter({ push: jest.fn().mockRejectedValue(offline()) });
    const one = track(new RealAreaSync('planner', deps));
    one.attach(adapter);
    await one.sync();
    one.enqueue({ key: 'as:a' });
    await new Promise((r) => setTimeout(r, 0));
    expect(JSON.parse(store.get('zuri.phase3.planner.state.u1')!).outbox[0].key).toBe('as:a');

    const again = track(new RealAreaSync('planner', deps)); // the app restarted
    const b = fakeAdapter();
    again.attach(b.adapter);
    await again.sync();
    expect(b.pushed.map((o) => o.key)).toEqual(['as:a']);
  });
});
