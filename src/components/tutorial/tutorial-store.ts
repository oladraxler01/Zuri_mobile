import { useSyncExternalStore } from 'react';
import { loadJSON, removeKey, saveJSON } from '@/utils/storage';

/**
 * Whether the tutorial is open, and which account still has to see it on this phone.
 * Finishing set-up asks for it once; Help opens it again at any time.
 */
const KEY = 'zuri.tutorial.v1';

let open = false;
let due: string | null = null;
const listeners = new Set<() => void>();

function setOpen(next: boolean) {
  open = next;
  listeners.forEach((fn) => fn());
}

export const openTutorial = () => setOpen(true);
export const closeTutorial = () => setOpen(false);

/** A new account just finished set-up. */
export function requestTutorial(userId: string | undefined): void {
  if (!userId) return;
  due = userId;
  saveJSON(KEY, userId); // in case the app closes before Home opens
}

/** Opens the tutorial if this account asked for it, once. */
export async function openIfDue(userId: string): Promise<void> {
  const waiting = due ?? (await loadJSON<string>(KEY));
  if (waiting !== userId) return;
  due = null;
  removeKey(KEY);
  setOpen(true);
}

export const useTutorialOpen = () =>
  useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => open
  );
