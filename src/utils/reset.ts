import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, Paths } from 'expo-file-system';
import { removeSavedFiles } from '@/utils/storage';

/**
 * "Delete all my data": every store subscribes with onReset() and puts its
 * in-memory state back to empty, then saved data and files are removed.
 * Resetting memory first matters: otherwise a store would save its old
 * state straight back after the storage was cleared.
 */

/** Saved lists of people, groups and shared things. (Other `zuri.` keys belong to the phone, or carry their own user id.) */
const SHARED_KEYS = ['library', 'groups', 'shared', 'sharing', 'people', 'class-packs', 'ai-quota'].map((k) => `zuri.${k}.`);

/** Saved data that belongs to the person using the app, not to the phone. */
export const isPersonalKey = (key: string) => key.startsWith('lexi.') || SHARED_KEYS.some((k) => key.startsWith(k));

type Listener = () => void;
const listeners = new Set<Listener>();

export function onReset(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

let keepingSignIn = false;
/** True while a reset that must not sign the user out is running (account switch). */
export function resetKeepsSignIn(): boolean {
  return keepingSignIn;
}

export async function resetAllData(opts: { keepSignIn?: boolean } = {}): Promise<void> {
  keepingSignIn = !!opts.keepSignIn;
  try {
    listeners.forEach((fn) => fn());
  } finally {
    keepingSignIn = false;
  }
  // Let stores re-render with empty state before wiping storage.
  await new Promise((r) => setTimeout(r, 50));
  const keys = (await AsyncStorage.getAllKeys()).filter(isPersonalKey);
  await AsyncStorage.multiRemove(keys);
  await removeSavedFiles();
  if (Platform.OS !== 'web') {
    const folders = [
      ...['lectures', 'materials', 'Audio', 'ExpoAudio'].map((name) => [Paths.document, name] as const),
      ...['shared', 'sending', 'chat-files'].map((name) => [Paths.cache, name] as const),
    ];
    for (const [place, name] of folders) {
      try {
        const dir = new Directory(place, name);
        if (dir.exists) dir.delete();
      } catch {
        // already gone
      }
    }
  }
}
