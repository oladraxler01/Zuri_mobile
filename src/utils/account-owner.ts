import AsyncStorage from '@react-native-async-storage/async-storage';
import { isPersonalKey, resetAllData } from '@/utils/reset';
import { hasSavedFiles, STORAGE_KEYS } from '@/utils/storage';

/**
 * Which account the data saved on this phone belongs to. Without this, a
 * second account on the same phone (or a brand-new sign-up) would inherit the
 * previous account's courses, lectures, materials and planner.
 */
const OWNER_KEY = 'lexi.owner.v1';
const IGNORED = new Set<string>([OWNER_KEY, 'lexi.session.v1', STORAGE_KEYS.schoolWords]);

const claimListeners = new Set<() => void>();

/**
 * Called after an account has claimed the phone's data (any other account's
 * data is already cleared by then). Server sync waits for this before it
 * uploads anything, so it never sends one account's data to another.
 */
export function onOwnerClaimed(fn: () => void): () => void {
  claimListeners.add(fn);
  return () => {
    claimListeners.delete(fn);
  };
}

function notifyClaimed() {
  claimListeners.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.warn('[owner] listener failed', e);
    }
  });
}

/** The account the phone's saved data belongs to, or null if unknown. */
export async function localDataOwner(): Promise<string | null> {
  return AsyncStorage.getItem(OWNER_KEY);
}

async function hasLocalData(): Promise<boolean> {
  if (hasSavedFiles()) return true;
  const keys = await AsyncStorage.getAllKeys();
  return keys.some((k) => isPersonalKey(k) && !IGNORED.has(k));
}

/**
 * Call when an account signs in. If the phone's data belongs to a different
 * account, it is cleared first (the server copy is untouched and syncs back
 * for that account). Returns true when it cleared data.
 * Data with no recorded owner (installs from before this check) is kept.
 */
export async function claimLocalData(userId: string): Promise<boolean> {
  const owner = await AsyncStorage.getItem(OWNER_KEY);
  if (owner === userId) return false;
  let cleared = false;
  if (owner && (await hasLocalData())) {
    await resetAllData({ keepSignIn: true });
    cleared = true;
  }
  await AsyncStorage.setItem(OWNER_KEY, userId);
  notifyClaimed();
  return cleared;
}

/** A brand-new account was just created: nothing on this phone can be its data. */
export async function startFreshForNewAccount(): Promise<void> {
  if (await hasLocalData()) await resetAllData({ keepSignIn: true });
  await AsyncStorage.removeItem(OWNER_KEY);
  notifyClaimed();
}
