import { useEffect, useSyncExternalStore } from 'react';
import { onReset } from '@/utils/reset';
import { loadJSON, saveJSON, STORAGE_KEYS } from '@/utils/storage';

/**
 * What Home remembers on this phone: what was opened last (History), and which
 * quick actions the student picked for their card. Cleared with the rest of an account's data.
 */
export type OpenedKind = 'lecture' | 'material' | 'course';
export interface Opened {
  kind: OpenedKind;
  id: string;
  /** When it was last opened. */
  at: string;
}

/** Never Record: that is the big button in the bar at the bottom. */
export const SHORTCUT_IDS = ['ask', 'upload', 'practise', 'bubbles', 'timetable', 'course', 'research', 'lectures', 'files', 'questions', 'talk', 'deadline', 'progress', 'history'] as const;
export type ShortcutId = (typeof SHORTCUT_IDS)[number];
/** One row. */
export const SHORTCUTS_SHOWN = 4;

interface Memory {
  opened: Opened[];
  /** Oldest pick first. Up to 1.3 a list of seven was kept as "shortcuts"; it is left behind. */
  actions: ShortcutId[];
}

const KEPT = 50;
const EMPTY: Memory = { opened: [], actions: ['ask', 'upload', 'practise', 'bubbles'] };

let memory = EMPTY;
let loading: Promise<void> | null = null;
/** Goes up on every reset, so a slow read can't bring back the last account's history. */
let turn = 0;
const listeners = new Set<() => void>();

function set(next: Memory, save = true) {
  memory = next;
  if (save) saveJSON(STORAGE_KEYS.homeMemory, memory);
  listeners.forEach((fn) => fn());
}

/** One entry each, newest first. */
const newest = (list: Opened[]) => {
  const seen = new Set<string>();
  return [...list]
    .sort((a, b) => b.at.localeCompare(a.at))
    .filter((o) => {
      const key = `${o.kind}:${o.id}`;
      return seen.has(key) ? false : !!seen.add(key);
    })
    .slice(0, KEPT);
};

function load(): Promise<void> {
  const mine = turn;
  loading ??= loadJSON<Partial<Memory>>(STORAGE_KEYS.homeMemory).then((saved) => {
    if (!saved || mine !== turn) return;
    const actions = Array.isArray(saved.actions) ? saved.actions.filter((s) => SHORTCUT_IDS.includes(s)).slice(0, SHORTCUTS_SHOWN) : EMPTY.actions;
    // Something may have been opened while this was being read.
    set({ opened: newest([...memory.opened, ...(Array.isArray(saved.opened) ? saved.opened : [])]), actions }, false);
  });
  return loading;
}

onReset(() => {
  turn++;
  loading = Promise.resolve(); // storage is about to be emptied: nothing to read back
  set(EMPTY, false);
});

export async function noteOpened(kind: OpenedKind, id: string): Promise<void> {
  const at = new Date().toISOString();
  const mine = turn;
  await load();
  if (mine === turn) set({ ...memory, opened: newest([{ kind, id, at }, ...memory.opened]) });
}

export async function clearHistory(): Promise<void> {
  await load();
  set({ ...memory, opened: [] });
}

/** Takes a quick action off, or puts it on. With all four there, the oldest pick makes room. */
export async function toggleShortcut(id: ShortcutId): Promise<void> {
  await load();
  const on = memory.actions;
  set({ ...memory, actions: on.includes(id) ? on.filter((s) => s !== id) : [...on, id].slice(-SHORTCUTS_SHOWN) });
}

export function useHomeMemory(): Memory {
  useEffect(() => {
    load();
  }, []);
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => memory,
  );
}

/** Remembers that this screen's lecture, file or course was opened. Nothing while it is still loading or gone. */
export function useOpened(kind: OpenedKind, id: string | undefined): void {
  useEffect(() => {
    if (id) noteOpened(kind, id);
  }, [kind, id]);
}
