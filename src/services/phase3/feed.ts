import { apiRequest } from '@/services/api-client';
import { AreaSync, type AreaAdapter, type SyncOp } from './engine';
import { EPOCH, field, type Store } from './common';

/**
 * Feed card state (read, dismissed, snoozed) on the server
 * (`/academic/feed/state`). The cards themselves are still built on each
 * device from the same inputs and share their ids. Docs: backend
 * `docs/integration/PLANNER_FEED_API.md`.
 *
 * Outbox key: `feed:state`, args `{ ids: [...] }` (the item ids that changed;
 * merged writes add up). Pushing sends each item's current read/hidden state.
 */

export const feedSync = new AreaSync('feed');
feedSync.listen();

export const FEED_KEY = 'feed:state';
const READ_CAP = 300;

export interface FeedState {
  read: string[];
  /** id → ISO time until which it's hidden (dismissed = far future, snoozed = tomorrow) */
  hidden: Record<string, string>;
}

interface ServerFeedItem {
  item_id: string;
  read: boolean;
  hidden_until: string | null;
  updated_at?: string;
}

export function mergeFeedState(s: FeedState, rows: ServerFeedItem[], skip: (id: string) => boolean): FeedState {
  const read = new Set(s.read);
  const hidden = { ...s.hidden };
  for (const r of rows) {
    if (skip(r.item_id)) continue;
    if (r.read) read.add(r.item_id);
    else read.delete(r.item_id);
    if (r.hidden_until) hidden[r.item_id] = r.hidden_until;
    else delete hidden[r.item_id];
  }
  return { read: [...read].slice(-READ_CAP), hidden };
}

export function createFeedAdapter(store: Store<FeedState>, pendingIds: () => Set<string>): AreaAdapter {
  return {
    async catchUp(cursor) {
      const res = await apiRequest('/academic/feed/state', { query: { updated_since: cursor ?? EPOCH } });
      const rows = field<ServerFeedItem[]>(res, 'items') ?? [];
      if (rows.length) {
        const waiting = pendingIds();
        store.set((s) => mergeFeedState(s, rows, (id) => waiting.has(id)));
      }
      return field<string>(res, 'server_time') ?? cursor;
    },

    async upload() {
      const s = store.get();
      if (!s.read.length && !Object.keys(s.hidden).length) return;
      // The stored object as it is.
      await apiRequest('/academic/feed/state', { method: 'POST', body: { read: s.read, hidden: s.hidden } });
    },

    async push(op: SyncOp) {
      const ids: string[] = op.args?.ids ?? [];
      if (!ids.length) return;
      const s = store.get();
      const read = new Set(s.read);
      const items = ids.map((id) => ({ item_id: id, read: read.has(id), hidden_until: s.hidden[id] ?? null }));
      for (let i = 0; i < items.length; i += 300) {
        await apiRequest('/academic/feed/state', { method: 'POST', body: { items: items.slice(i, i + 300) } });
      }
    },
  };
}
