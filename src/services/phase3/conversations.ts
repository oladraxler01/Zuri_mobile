import { apiRequest } from '@/services/api-client';
import type { ChatMessage, Conversation } from '@/context/conversations-context';
import { AreaSync, isNotFound, uploadInBatches, type AreaAdapter, type SyncOp } from './engine';
import { body, conflictCurrent, enc, EPOCH, field, isDeletedElsewhere, newer, pMap, type Store } from './common';

/**
 * Ask conversations on the server (`/conversations`, the AI service).
 * Docs: backend `docs/integration/CONVERSATIONS_API.md`.
 *
 * Outbox keys: `conv:<phone id>`, args `{ meta?: true }` when the title or
 * star changed. Pushing a key: create it on the server if needed, PATCH the
 * title/star, and append messages the server doesn't have yet (each with a
 * client_message_id, so a retry never adds one twice). A conversation gone
 * from the phone is deleted on the server.
 */

export const conversationsSync = new AreaSync('conversations');
conversationsSync.listen();

export const convKey = (id: string) => `conv:${id}`;

interface ServerConversation {
  id: string;
  client_id: string | null;
  title: string;
  scope?: Conversation['scope'] | null;
  saved: boolean;
  message_count?: number;
  last_message_at?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

interface ServerMessage {
  role: 'user' | 'assistant';
  text: string;
  sources?: any[] | null;
  widget?: ChatMessage['widget'] | null;
  citations?: string[] | null;
}

const toLocalMessage = (m: ServerMessage): ChatMessage => ({
  role: m.role === 'assistant' ? 'zuri' : 'user',
  text: m.text,
  ...(m.sources?.length ? { sources: m.sources } : {}),
  ...(m.widget ? { widget: m.widget } : {}),
  ...(m.citations?.length ? { citations: m.citations } : {}),
  synced: true,
});

const toServerMessage = (m: ChatMessage) => ({
  role: m.role === 'zuri' ? 'assistant' : 'user',
  text: m.text,
  ...(m.sources?.length ? { sources: m.sources.slice(0, 50) } : {}),
  ...(m.widget ? { widget: m.widget } : {}),
  ...(m.citations?.length ? { citations: m.citations } : {}),
});

/** The phone's own Conversation shape, without the sync bookkeeping. */
export function toImportShape(c: Conversation) {
  return {
    id: c.id,
    title: c.title,
    scope: c.scope,
    saved: c.saved,
    createdAt: c.createdAt,
    updatedAt: c.updatedAt,
    // The import takes the phone's roles (user | zuri).
    messages: c.messages.filter((m) => m.text?.trim() && !m.failed && !m.pending).map((m) => ({ ...toServerMessage(m), role: m.role })),
  };
}

/** The server's messages, with what only this phone knows about them: files, follow-ups, a question still being answered. */
function withPhoneParts(messages: ChatMessage[], mine: ChatMessage[]): ChatMessage[] {
  const left = mine.filter((m) => m.files || m.followUps || m.stopped);
  const merged = messages.map((m) => {
    const at = left.findIndex((x) => x.role === m.role && x.text === m.text);
    if (at < 0) return m;
    const [{ files, followUps, stopped }] = left.splice(at, 1);
    return { ...m, ...(files ? { files } : {}), ...(followUps ? { followUps } : {}), ...(stopped ? { stopped } : {}) };
  });
  return [...merged, ...mine.filter((m) => m.pending)];
}

function fromServer(row: ServerConversation, prev: Conversation | undefined, messages: ChatMessage[] | undefined): Conversation {
  return {
    id: row.client_id ?? row.id,
    title: row.title || prev?.title || 'Conversation',
    scope: { ...(row.scope ?? prev?.scope ?? {}), ...(prev?.scope.lectureId ? { lectureId: prev.scope.lectureId } : {}) },
    messages: messages ? withPhoneParts(messages, prev?.messages ?? []) : prev?.messages ?? [],
    createdAt: row.created_at ?? prev?.createdAt,
    updatedAt: row.last_message_at ?? row.updated_at,
    saved: !!row.saved,
    serverId: row.id,
    serverUpdatedAt: row.updated_at,
  };
}

const byActivity = (a: Conversation, b: Conversation) => b.updatedAt.localeCompare(a.updatedAt);

export function createConversationsAdapter(store: Store<Conversation[]>): AreaAdapter {
  const find = (id: string) => store.get().find((c) => c.id === id);
  const patchLocal = (id: string, f: (c: Conversation) => Conversation) => store.set((list) => list.map((c) => (c.id === id ? f(c) : c)));
  const removeLocal = (id: string) => store.set((list) => list.filter((c) => c.id !== id));

  const applyServerMeta = (id: string, row: ServerConversation | undefined) => {
    if (!row?.id) return;
    patchLocal(id, (c) => ({ ...c, title: row.title || c.title, saved: !!row.saved, serverId: row.id, serverUpdatedAt: row.updated_at }));
  };

  return {
    async catchUp(cursor, ctx) {
      const rows: ServerConversation[] = [];
      let page: string | undefined;
      do {
        const res = await apiRequest('/conversations', { query: { updated_since: cursor ?? EPOCH, limit: '100', cursor: page } });
        rows.push(...(field<ServerConversation[]>(res, 'conversations') ?? []));
        page = field<string | null>(res, 'next_cursor') ?? undefined;
      } while (page);

      let next = cursor;
      rows.forEach((r) => (next = newer(next, r.updated_at)));

      // Messages for chats that grew on another device (lists don't include messages).
      const local = new Map(store.get().map((c) => [c.id, c]));
      const needMessages = rows.filter((r) => {
        const id = r.client_id ?? r.id;
        if (r.deleted_at || ctx.pending.has(convKey(id))) return false;
        return (r.message_count ?? 0) > (local.get(id)?.messages.filter((m) => !m.failed && !m.pending).length ?? 0);
      });
      const fetched = new Map<string, ChatMessage[]>();
      await pMap(needMessages, 4, async (r) => {
        try {
          const res = body(await apiRequest(`/conversations/${enc(r.id)}`, { query: { messages_limit: '500' } }));
          fetched.set(r.id, (field<ServerMessage[]>(res, 'messages') ?? []).map(toLocalMessage));
        } catch (e) {
          if (!isNotFound(e)) throw e; // deleted since the list was read: the next catch-up removes it
        }
      });

      if (rows.length) {
        store.set((list) => {
          const map = new Map(list.map((c) => [c.id, c]));
          for (const r of rows) {
            const id = r.client_id ?? r.id;
            const prev = map.get(id);
            if (ctx.pending.has(convKey(id))) {
              // Local writes win; just remember the server id.
              if (prev && !prev.serverId) map.set(id, { ...prev, serverId: r.id });
              continue;
            }
            if (r.deleted_at) map.delete(id);
            else map.set(id, fromServer(r, prev, fetched.get(r.id)));
          }
          return [...map.values()].sort(byActivity).slice(0, 200);
        });
      }
      return next;
    },

    async upload() {
      const list = store.get().filter((c) => c.messages.length);
      await uploadInBatches(list, 50, async (batch) => {
        const res = await apiRequest('/conversations/import', { method: 'POST', body: { conversations: batch.map(toImportShape) }, timeoutMs: 60_000 });
        const items = field<{ client_id: string; id: string; status: string }[]>(res, 'items') ?? [];
        const sent = new Map(batch.map((c) => [c.id, c.messages.length]));
        store.set((cur) =>
          cur
            .filter((c) => !items.some((i) => i.client_id === c.id && i.status === 'deleted'))
            .map((c) => {
              const item = items.find((i) => i.client_id === c.id);
              if (!item) return c;
              const n = sent.get(c.id) ?? 0;
              // Only the messages that went up are on the server; later ones are pushed from the outbox.
              return { ...c, serverId: item.id, messages: c.messages.map((m, i) => (i < n ? { ...m, synced: true } : m)) };
            })
        );
      });
    },

    async push(op: SyncOp) {
      const id = op.key.slice('conv:'.length);
      let c = find(id);
      if (!c) {
        try {
          await apiRequest(`/conversations/${enc(id)}`, { method: 'DELETE' });
        } catch (e) {
          if (!isNotFound(e)) throw e;
        }
        return;
      }
      let sendMeta = !!op.args?.meta;
      if (!c.serverId) {
        // Idempotent by client_id: returns the stored copy (unchanged) if a chat turn already made it.
        const created = body<ServerConversation>(
          await apiRequest('/conversations', {
            method: 'POST',
            body: { client_id: c.id, title: c.title, scope: c.scope, saved: c.saved },
          })
        );
        applyServerMeta(id, created);
        sendMeta = !!created && (created.title !== c.title || !!created.saved !== c.saved);
        if (sendMeta) patchLocal(id, (x) => ({ ...x, title: c!.title, saved: c!.saved }));
      }
      c = find(id);
      if (!c) return;
      if (sendMeta) {
        try {
          const row = body<ServerConversation>(
            await apiRequest(`/conversations/${enc(id)}`, {
              method: 'PATCH',
              body: { title: c.title, saved: c.saved, ...(c.serverUpdatedAt ? { base_updated_at: c.serverUpdatedAt } : {}) },
            })
          );
          applyServerMeta(id, row);
        } catch (e) {
          const current = conflictCurrent<ServerConversation>(e);
          if (!current) throw e;
          applyServerMeta(id, current); // someone else changed it: take theirs
        }
      }
      c = find(id);
      if (!c) return;
      const unsynced = c.messages.map((m, i) => ({ m, i })).filter(({ m }) => !m.synced && !m.failed && !m.pending); // an error message is not an answer
      const empty = unsynced.filter(({ m }) => !m.text?.trim()).map(({ i }) => i);
      const toSend = unsynced.filter(({ m }) => m.text?.trim());
      for (let k = 0; k < toSend.length; k += 100) {
        const chunk = toSend.slice(k, k + 100);
        await apiRequest(`/conversations/${enc(id)}/messages`, {
          method: 'POST',
          body: { messages: chunk.map(({ m, i }) => ({ ...toServerMessage(m), client_message_id: `${id}:${i}` })) },
        });
        const done = new Set(chunk.map(({ i }) => i));
        patchLocal(id, (x) => ({ ...x, messages: x.messages.map((m, i) => (done.has(i) ? { ...m, synced: true } : m)) }));
      }
      if (empty.length) {
        const skip = new Set(empty);
        patchLocal(id, (x) => ({ ...x, messages: x.messages.map((m, i) => (skip.has(i) ? { ...m, synced: true } : m)) }));
      }
    },

    onConflict(op, err) {
      const id = op.key.slice('conv:'.length);
      if (isDeletedElsewhere(err)) removeLocal(id);
      else applyServerMeta(id, conflictCurrent(err));
    },
  };
}
