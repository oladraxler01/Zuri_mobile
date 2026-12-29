import React, { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
  /** Adds messages. A question that failed just before (never sent) makes room: it was asked again. */
  append: (id: string, messages: ChatMessage[], again?: boolean) => void;
  /** The AI chat saved this conversation on the server: remember its server id. */
  noteServerId: (id: string, serverId: string) => void;
  toggleSaved: (id: string) => void;
  rename: (id: string, title: string) => void;
  remove: (id: string) => void;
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
      if (v) setList(() => v);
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

  const now = () => new Date().toISOString();
  const queue = (id: string, meta = false) => conversationsSync.enqueue({ key: convKey(id), args: meta ? { meta: true } : {} });
  const sorted = useMemo(() => [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [list]);
  const value: ConversationsContextType = {
    conversations: sorted,
    get: (id) => list.find((c) => c.id === id),
    newId: () => `cv_${Date.now().toString(36)}`,
    start: (scope, messages, givenId) => {
      const id = givenId ?? `cv_${Date.now().toString(36)}`;
      const firstQ = messages.find((m) => m.role === 'user')?.text ?? 'Conversation';
      const title = firstQ.length > 60 ? `${firstQ.slice(0, 57)}…` : firstQ;
      // The server keeps 200 too (oldest unstarred removed first); it tells this phone when it removes one.
      setList((x) => [{ id, title, scope, messages, createdAt: now(), updatedAt: now(), saved: false }, ...x.filter((c) => c.id !== id)].slice(0, 200));
      queue(id);
      return id;
    },
    append: (id, messages, again) => {
      const kept = (old: ChatMessage[]) => (again && old.at(-1)?.failed && old.at(-2)?.failed && old.at(-2)?.role === 'user' ? old.slice(0, -2) : old);
      setList((x) => x.map((c) => (c.id === id ? { ...c, messages: [...kept(c.messages), ...messages], updatedAt: now() } : c)));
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
