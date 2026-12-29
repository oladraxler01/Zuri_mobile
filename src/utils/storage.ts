import AsyncStorage from '@react-native-async-storage/async-storage';

/** Read a JSON value saved on the device; returns undefined if missing or unreadable. */
export async function loadJSON<T>(key: string): Promise<T | undefined> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : undefined;
  } catch (e) {
    console.warn(`Could not read ${key}`, e);
    return undefined;
  }
}

/** Save a JSON value on the device (fire and forget). */
export function saveJSON(key: string, value: unknown): void {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch((e) => console.warn(`Could not save ${key}`, e));
}

export function removeKey(key: string): void {
  AsyncStorage.removeItem(key).catch(() => {});
}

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
