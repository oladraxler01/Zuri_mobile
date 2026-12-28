import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { apiRequest, currentUser, onAuthChange } from '@/services/api-client';

/**
 * Which backend build phases are switched on for this student
 * (GET /academic/feature-flags → { onboarding_v1: true, proactive_worker: false, … }).
 * Flags are off unless an admin turns them on (per student, institution or everyone),
 * so features that depend on them check here first. Refreshed on every sign-in and
 * at most every 5 minutes; anything unknown or failed counts as off. The last answer is
 * kept on the phone, so the app opens with it instead of flashing the "off" version.
 */

export type FlagName = 'home_bento' | 'voice_chat_v1' | 'onboarding_v1' | 'proactive_worker' | 'class_session' | 'recording' | 'debrief' | 'readiness' | 'online_classes_v1' | 'companion' | 'classmates' | 'class_packs';
export type Flags = Partial<Record<FlagName, boolean>>;

const SAVED_KEY = 'zuri.flags.v1';

let flags: Flags = {};
/** The account `flags` belong to. */
let owner: string | undefined;
let loadedAt = 0;
let inflight: Promise<Flags> | null = null;
const listeners = new Set<(f: Flags) => void>();

function apply(next: Flags) {
  flags = next;
  listeners.forEach((fn) => fn(flags));
}

/** Start again for a different account (or nobody). */
function switchTo(userId: string | undefined) {
  owner = userId;
  loadedAt = 0;
  inflight = null;
  apply({});
}

async function readSaved(userId: string): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(SAVED_KEY);
    const saved = raw ? (JSON.parse(raw) as { userId: string; flags: Flags }) : null;
    // The server's answer, if it got here first, wins.
    if (saved?.userId === userId && owner === userId && !loadedAt) apply(saved.flags);
  } catch {
    // Nothing usable saved: off until the server answers.
  }
}

/** Fetch the flags (cached for 5 minutes). Never throws. */
export async function loadFlags(force = false): Promise<Flags> {
  const userId = currentUser()?.id;
  if (owner !== userId) {
    switchTo(userId);
    if (userId) readSaved(userId);
  }
  if (!userId) return flags;
  if (!force && Date.now() - loadedAt < 5 * 60_000) return flags;
  if (inflight) return inflight;
  const request: Promise<Flags> = apiRequest<Record<string, unknown>>('/academic/feature-flags', { timeoutMs: 10_000 })
    .then((res) => {
      if (owner !== userId) return flags; // someone else signed in meanwhile
      loadedAt = Date.now();
      apply(Object.fromEntries(Object.entries(res ?? {}).map(([k, v]) => [k, v === true])) as Flags);
      AsyncStorage.setItem(SAVED_KEY, JSON.stringify({ userId, flags })).catch(() => {});
      return flags;
    })
    .catch(() => flags)
    .finally(() => {
      if (inflight === request) inflight = null;
    });
  inflight = request;
  return request;
}

/** The last loaded value of a flag (false until loaded). */
export function isOn(name: FlagName): boolean {
  return flags[name] === true;
}

// Signing in or switching school asks again; the old answer stays until the new one arrives.
onAuthChange(() => {
  loadFlags(true);
});

/** React hook: re-renders when the flags change. */
export function useFlag(name: FlagName): boolean {
  const [on, setOn] = useState(isOn(name));
  useEffect(() => {
    const fn = (f: Flags) => setOn(f[name] === true);
    listeners.add(fn);
    fn(flags); // may have changed since the first render
    loadFlags().then(fn);
    return () => {
      listeners.delete(fn);
    };
  }, [name]);
  return on;
}
