import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatFile } from '@/services/chat-files';
import type { SourceHit } from '@/utils/source-search';
import { loadJSON, saveJSON } from '@/utils/storage';
import { onReset } from '@/utils/reset';
import { useNetwork } from '@/context/network-context';
import { conversationsSync, convKey, createConversationsAdapter } from '@/services/phase3/conversations';

const KEY = 'lexi.conversations.v1';

export interface ChatMessage {
  role: 'user' | 'zuri';
  text: string;
  sources?: SourceHit[];
  /** Flashcards / quiz / concept card from the course study partner. */
  widget?: { type: string; data: Record<string, any> };
  /** Citations the study partner gave (course material references). */
  citations?: string[];
  /** true once the server has this message (Phase 3 sync) */
  synced?: boolean;
  /** Phone only: the answer failed (shows "Try again"), or it's the question it failed on. Not sent to the server. */
  failed?: boolean;
  /** Phone only: the student stopped this answer part-way. */
  stopped?: boolean;
  /** Phone only: this question is being answered now. */
  pending?: boolean;
  /** Phone only: photos and files sent with this question. */
  files?: ChatFile[];
  /** Phone only: what to ask next, written for this answer. */
  followUps?: string[];
}

export interface Conversation {
  id: string;
  title: string;
  /**
   * mode 'notes': only the student's lectures and documents. 'everything' (or unset, older chats):
   * notes plus their classes, tests, recordings and research projects, and general knowledge.
   */
  scope: { courseId?: string; materialId?: string; projectId?: string; /** Phone only: the server doesn't keep it. */ lectureId?: string; mode?: 'notes' | 'everything' };
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
  /** starred / saved by the student */
  saved: boolean;
  /** The server's id once it has this chat, and its updated_at (for conflict checks). */
  serverId?: string;
  serverUpdatedAt?: string;
}

interface ConversationsContextType {
  conversations: Conversation[];
  get: (id: string) => Conversation | undefined;
  /** A fresh id for a chat that doesn't exist yet (so the first AI call can save under it). */
  newId: () => string;
  /** create a conversation with its first messages; returns its id */
  start: (scope: Conversation['scope'], messages: ChatMessage[], id?: string) => string;
  /**
   * A question was asked: kept straight away, so leaving (or closing the app) never loses it.
   * append() then puts the finished turn in its place. `again`: the turn that failed just before makes room.
   */
  ask: (id: string, scope: Conversation['scope'], question: ChatMessage, again?: boolean) => void;
  append: (id: string, messages: ChatMessage[]) => void;
  /** The AI chat saved this conversation on the server: remember its server id. */
  noteServerId: (id: string, serverId: string) => void;
  toggleSaved: (id: string) => void;
  rename: (id: string, title: string) => void;
  remove: (id: string) => void;
}

const now = () => new Date().toISOString();
const freshId = () => `cv_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

function newChat(id: string, scope: Conversation['scope'], messages: ChatMessage[]): Conversation {
  const firstQ = (messages.find((m) => m.role === 'user')?.text ?? '').replace(/\s+/g, ' ').trim() || 'Conversation';
  const title = firstQ.length > 60 ? `${firstQ.slice(0, 57)}…` : firstQ;
  return { id, title, scope, messages, createdAt: now(), updatedAt: now(), saved: false };
}

const MOST = 200;
/** The server keeps 200 too, and like here the oldest unsaved go first. A saved chat is never dropped. */
function trim(list: Conversation[]): Conversation[] {
  const extra = list.length - MOST;
  if (extra <= 0) return list;
  const drop = new Set(
    list
      .filter((c) => !c.saved)
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
      .slice(0, extra)
      .map((c) => c.id)
  );
  return list.filter((c) => !drop.has(c.id));
}

/** The finished turn in place of its waiting question, or of the server's copy if that arrived first. */
function withTurn(old: ChatMessage[], turn: ChatMessage[]): ChatMessage[] {
  const at = old.findIndex((m) => m.pending);
  const kept = at < 0 ? old : [...old.slice(0, at), ...old.slice(at + 1)];
  const tail = kept.slice(-turn.length);
  const arrived = tail.length === turn.length && tail.every((m, i) => m.synced && m.role === turn[i].role && m.text === turn[i].text);
  return [...(arrived ? kept.slice(0, -turn.length) : kept), ...turn];
}

/** The app closed while Zuri was answering: the question is still there, with Try again. */
function finishInterrupted(c: Conversation): Conversation {
  if (!c.messages.some((m) => m.pending)) return c;
  return {
    ...c,
    messages: c.messages.flatMap((m): ChatMessage[] =>
      m.pending ? [{ ...m, pending: undefined, failed: true }, { role: 'zuri', text: 'The app closed before Zuri finished answering.', failed: true }] : [m]
    ),
  };
}

const Ctx = createContext<ConversationsContextType | undefined>(undefined);

/**
 * Ask history. Saved on the phone, and on the server when signed in
 * (services/phase3/conversations.ts): the phone store is the offline cache,
 * changes are queued and sent when online, and other devices' chats arrive
 * through the catch-up.
 */
export function ConversationsProvider({ children }: { children: React.ReactNode }) {
  const [list, setListState] = useState<Conversation[]>([]);
  const [loaded, setLoaded] = useState(false);
  const { isOnline } = useNetwork();
  // Always the latest list, for the sync adapter (which runs outside React).
  const ref = useRef<Conversation[]>([]);
  const setList = (fn: (x: Conversation[]) => Conversation[]) => {
    ref.current = fn(ref.current);
    setListState(ref.current);
  };

  // "Delete all my data" empties this store.
  useEffect(() => onReset(() => setList(() => [])), []);

  useEffect(() => {
    loadJSON<Conversation[]>(KEY).then((v) => {
      if (v) setList((now) => [...now, ...v.filter((c) => !now.some((x) => x.id === c.id)).map(finishInterrupted)]);
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    if (loaded) saveJSON(KEY, list);
  }, [list, loaded]);

  // Server sync starts once the phone copy has been read (so the upload sees it).
  useEffect(() => {
    if (!loaded) return;
    return conversationsSync.attach(createConversationsAdapter({ get: () => ref.current, set: setList }));
  }, [loaded]);
  useEffect(() => {
    if (loaded && isOnline) conversationsSync.schedule(0);
  }, [loaded, isOnline]);

  const queue = (id: string, meta = false) => conversationsSync.enqueue({ key: convKey(id), args: meta ? { meta: true } : {} });
  const sorted = useMemo(() => [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [list]);
  const value: ConversationsContextType = {
    conversations: sorted,
    get: (id) => list.find((c) => c.id === id),
    newId: freshId,
    start: (scope, messages, givenId) => {
      const id = givenId ?? freshId();
      setList((x) => trim([newChat(id, scope, messages), ...x.filter((c) => c.id !== id)]));
      queue(id);
      return id;
    },
    ask: (id, scope, question, again) => {
      const q = { ...question, pending: true };
      const failedTurn = (old: ChatMessage[]) => !!again && !!old.at(-1)?.failed && !!old.at(-2)?.failed && old.at(-2)?.role === 'user';
      setList((x) =>
        x.some((c) => c.id === id)
          ? x.map((c) => (c.id === id ? { ...c, messages: [...(failedTurn(c.messages) ? c.messages.slice(0, -2) : c.messages), q], updatedAt: now() } : c))
          : trim([newChat(id, scope, [q]), ...x])
      );
    },
    append: (id, messages) => {
      setList((x) => x.map((c) => (c.id === id ? { ...c, messages: withTurn(c.messages, messages), updatedAt: now() } : c)));
      queue(id);
    },
    noteServerId: (id, serverId) => setList((x) => x.map((c) => (c.id === id && !c.serverId ? { ...c, serverId } : c))),
    toggleSaved: (id) => {
      setList((x) => x.map((c) => (c.id === id ? { ...c, saved: !c.saved } : c)));
      queue(id, true);
    },
    rename: (id, title) => {
      setList((x) => x.map((c) => (c.id === id ? { ...c, title } : c)));
      queue(id, true);
    },
    remove: (id) => {
      setList((x) => x.filter((c) => c.id !== id));
      queue(id);
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useConversations() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useConversations must be used within a ConversationsProvider');
  return c;
}
