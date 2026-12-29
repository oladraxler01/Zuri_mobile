import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

/**
 * What the app keeps on the device.
 *
 * Small things live in AsyncStorage. Everything that grows with use (lectures, files, chats…) is a file of
 * its own on phones: Android can't read an AsyncStorage value back once it passes about 2 MB, and all of
 * AsyncStorage together stops at 6 MB. A few long lectures are enough for that.
 */

// Keys keep the old 'lexi.' prefix on purpose: renaming them would wipe data
// already saved on testers' phones (profile, lectures, sign-in).
export const STORAGE_KEYS = {
  session: 'lexi.session.v1',
  academic: 'lexi.academic.v1',
  lectures: 'lexi.lectures.v1',
  materials: 'lexi.materials.v1',
  planner: 'lexi.planner.v1',
  lecturer: 'lexi.lecturer.v1',
  institution: 'lexi.institution.v1',
  /** The app (student, lecturer, School Board) each account last used on this phone. */
  roleByAccount: 'lexi.roleByAccount.v1',
  /** When each account allowed sending its study material to AI companies. */
  aiPermission: 'lexi.aiPermission.v1',
  /** The signed-in account's memberships, to pick its school's words offline. */
  schoolWords: 'lexi.schoolWords.v1',
  /** What was opened last, and the shortcuts picked for Home. */
  homeMemory: 'lexi.homeMemory.v1',
  /** Typed or attached in chat, not sent yet. */
  chatDrafts: 'lexi.chatDrafts.v1',
} as const;

/** Saved as files on phones, because they grow. */
const IN_FILES = new Set<string>([
  STORAGE_KEYS.lectures,
  STORAGE_KEYS.materials,
  STORAGE_KEYS.academic,
  STORAGE_KEYS.planner,
  STORAGE_KEYS.lecturer,
  'lexi.conversations.v1',
  'lexi.progress.v1',
  'lexi.research.v1',
  'lexi.feed.v1',
]);
const inFile = (key: string) => Platform.OS !== 'web' && IN_FILES.has(key);
const folder = () => new Directory(Paths.document, 'store');

/**
 * Read a JSON value saved on the device; undefined if there is none. One that can't be read is put aside,
 * never written over: a store that starts empty saves itself again straight away.
 */
export async function loadJSON<T>(key: string): Promise<T | undefined> {
  if (inFile(key)) {
    // The .tmp is complete when the phone closed Zuri between removing the old file and renaming the new one.
    for (const name of [`${key}.json`, `${key}.tmp`]) {
      try {
        const file = new File(folder(), name);
        if (file.exists) return JSON.parse(await file.text()) as T;
      } catch (e) {
        console.warn(`Could not read ${name}`, e);
        if (name.endsWith('.json')) putAside(key);
      }
    }
  }
  // Also where versions before 1.4 kept the big ones: the first save moves them to a file.
  try {
    const raw = await AsyncStorage.getItem(key);
    const value = raw ? (JSON.parse(raw) as T) : undefined;
    if (raw && inFile(key)) moving.add(key);
    return value;
  } catch (e) {
    console.warn(`Could not read ${key}`, e);
    return undefined;
  }
}

function putAside(key: string) {
  try {
    new File(folder(), `${key}.json`).moveSync(new File(folder(), `${key}.damaged`), { overwrite: true });
  } catch {
    // it stays where it is
  }
}

/** Read from AsyncStorage: once it is in a file, that copy can go. One that couldn't be read stays. */
const moving = new Set<string>();
/** The newest value of each key still to be written, and the write that is on its way. */
const next = new Map<string, unknown>();
const writing = new Map<string, Promise<boolean>>();

/** Save a JSON value on the device. Resolves to whether it is really there; it never throws. */
export function saveJSON(key: string, value: unknown): Promise<boolean> {
  if (!inFile(key)) {
    return AsyncStorage.setItem(key, JSON.stringify(value)).then(
      () => true,
      (e) => saveFailed(key, e)
    );
  }
  // One write at a time per key. Values that were replaced while waiting are never written.
  next.set(key, value);
  let run = writing.get(key);
  if (!run) {
    run = writeLatest(key).finally(() => writing.delete(key));
    writing.set(key, run);
  }
  return run;
}

async function writeLatest(key: string): Promise<boolean> {
  let saved = true;
  while (next.has(key)) {
    const value = next.get(key);
    next.delete(key);
    try {
      const dir = folder();
      if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
      const file = new File(dir, `${key}.tmp`);
      await file.write(JSON.stringify(value));
      await file.move(new File(dir, `${key}.json`), { overwrite: true });
      if (moving.delete(key)) await AsyncStorage.removeItem(key);
      saved = true;
    } catch (e) {
      saved = saveFailed(key, e);
    }
  }
  return saved;
}

let onFailed: (() => void) | null = null;
/** Told when something could not be saved: in practice, the phone is full. */
export function onSaveFailed(fn: () => void): () => void {
  onFailed = fn;
  return () => {
    if (onFailed === fn) onFailed = null;
  };
}
function saveFailed(key: string, e: unknown): false {
  console.warn(`Could not save ${key}`, e);
  onFailed?.();
  return false;
}

/** Whether any of the big ones is saved on this phone. */
export function hasSavedFiles(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    return folder().exists;
  } catch {
    return false;
  }
}

/** Remove all of them, after any write that is still on its way. */
export async function removeSavedFiles(): Promise<void> {
  next.clear();
  await Promise.all(writing.values());
  try {
    if (hasSavedFiles()) folder().delete();
  } catch (e) {
    console.warn('Could not remove saved data', e);
  }
}

export function removeKey(key: string): Promise<void> {
  return AsyncStorage.removeItem(key).catch(() => {});
}
