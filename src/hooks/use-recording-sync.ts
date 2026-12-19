import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';
import { useFlag } from '@/services/feature-flags';
import type { Lecture } from '@/types/lecture';

// ─── what is uploading right now (shown on cards and the lecture screen) ───

let active: { id: string; fraction: number } | null = null;
/** Lectures the student chose to upload now, mobile data included. */
export const anyNetwork = new Set<string>();
const listeners = new Set<() => void>();
const kickListeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
export function setActive(next: typeof active) {
  active = next;
  listeners.forEach((fn) => fn());
}

/** Called when the student asks for an upload now. */
export function onUploadNow(fn: () => void): () => void {
  kickListeners.add(fn);
  return () => {
    kickListeners.delete(fn);
  };
}

/** Upload this recording now, on whatever connection there is. */
export function uploadNow(id: string) {
  anyNetwork.add(id);
  kickListeners.forEach((fn) => fn());
}

// ─── state ─────────────────────────────────────────────────────────────

export type SyncState = 'synced' | 'uploading' | 'not-synced' | 'refused';

const hasAudio = (l: Lecture) => !!l.audioUri || !!l.extraAudioUris?.length;

/** Null when there is nothing to sync: no recording on this phone, an online class, or the web app. */
export function syncState(l: Lecture, uploadingId?: string): SyncState | null {
  if (l.classSessionId || Platform.OS === 'web') return null;
  if (l.backup?.state === 'synced') return 'synced';
  if (!hasAudio(l)) return null;
  if (uploadingId === l.id) return 'uploading';
  return l.backup?.state === 'refused' ? 'refused' : 'not-synced';
}

export function useRecordingSync(l: Lecture): { state: SyncState | null; fraction: number } {
  const on = useFlag('recording');
  const now = useSyncExternalStore(
    subscribe,
    () => active,
    () => null,
  );
  const state = syncState(l, now?.id);
  return { state: on || state === 'synced' ? state : null, fraction: now?.id === l.id ? now.fraction : 0 };
}
