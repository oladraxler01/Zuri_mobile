import { useEffect, useSyncExternalStore } from 'react';
import { AppState, Linking, Platform, type AppStateStatus } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { API_BASE } from '@/services/api-config';
import { isRecordingBusy, onRecordingBusyChange } from '@/services/recording/busy';

/**
 * Tells people when a newer version is in the App Store / Google Play.
 * (Small updates that skip the store are in app-updates.ts.)
 *
 * The server says which version is newest and which is the oldest still allowed:
 *   offer     a newer one exists: a pop-up with "Update" and "Later" (hidden for a day)
 *   required  this one is too old, or the server refused it (HTTP 426): only the update page
 * Never while a lecture is being recorded or waiting to be saved. No answer, or an
 * answer that makes no sense, shows nothing: a server problem must not lock anyone out.
 */
export type StorePrompt = 'none' | 'offer' | 'required';

export const APP_STORE_ID = '6846432229';
export const LATER_KEY = 'zuri.store-update.later.v1';
const LATER_MS = 24 * 60 * 60 * 1000;
const CHECK_EVERY_MS = 60 * 60 * 1000;
const TIMEOUT_MS = 10_000;

let offered = ''; // the newer version to offer
let tooOld = false;
let refused = false;
let lastCheck = 0;
let started = false;
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((fn) => fn());

type Version = [number, number, number];

function parse(v: unknown): Version | null {
  const found = typeof v === 'string' ? /^(\d+)\.(\d+)(?:\.(\d+))?$/.exec(v.trim()) : null;
  return found ? [Number(found[1]), Number(found[2]), Number(found[3] ?? 0)] : null;
}

/** Whether version `a` is older than `b`. False when either can't be read. */
export function isOlder(a: unknown, b: unknown): boolean {
  const x = parse(a);
  const y = parse(b);
  if (!x || !y) return false;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i];
  return false;
}

export function storePrompt(): StorePrompt {
  if (isRecordingBusy()) return 'none';
  if (tooOld || refused) return 'required';
  return offered ? 'offer' : 'none';
}

/** The server turned this version away (HTTP 426). */
export function noteVersionRefused(): void {
  if (Platform.OS === 'web' || refused) return;
  refused = true;
  changed();
}

async function saidLater(version: string): Promise<boolean> {
  try {
    const saved = JSON.parse((await AsyncStorage.getItem(LATER_KEY)) ?? 'null');
    const age = Date.now() - Number(saved?.at);
    return saved?.version === version && age >= 0 && age < LATER_MS;
  } catch {
    return false;
  }
}

/** Ask the server, at most once an hour unless the update page is already showing. */
export async function checkStoreVersion(): Promise<void> {
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return;
  const since = Date.now() - lastCheck; // negative if the phone's clock was moved back: check again
  if (!tooOld && !refused && since >= 0 && since < CHECK_EVERY_MS) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/app/version`, { signal: controller.signal });
    if (!res.ok) return;
    const mine = (await res.json())?.[Platform.OS];
    if (!mine) return;
    lastCheck = Date.now();
    const installed = Constants.expoConfig?.version;
    const newer = isOlder(installed, mine.latest) ? String(mine.latest) : '';
    const later = !!newer && (await saidLater(newer));
    tooOld = isOlder(installed, mine.minimum);
    refused = false; // if it's still refused, the next request says so again
    offered = later ? '' : newer;
    changed();
  } catch {
    // Offline or the server is unreachable: ask again next time.
  } finally {
    clearTimeout(timer);
  }
}

/** Hide the pop-up for a day. A newer version than this one asks again straight away. */
export function updateLater(): void {
  if (!offered) return;
  AsyncStorage.setItem(LATER_KEY, JSON.stringify({ version: offered, at: Date.now() })).catch(() => {});
  offered = '';
  changed();
}

/** Open Zuri's own page in the App Store or Google Play. */
export async function openStore(): Promise<void> {
  const id = Constants.expoConfig?.android?.package ?? 'com.zurilearn.app';
  const [app, web] =
    Platform.OS === 'ios'
      ? [`itms-apps://apps.apple.com/app/id${APP_STORE_ID}`, `https://apps.apple.com/app/id${APP_STORE_ID}`]
      : [`market://details?id=${id}`, `https://play.google.com/store/apps/details?id=${id}`];
  try {
    await Linking.openURL(app);
  } catch {
    await Linking.openURL(web).catch(() => {}); // no store app on this phone
  }
}

function start() {
  if (started) return;
  started = true;
  checkStoreVersion();
  AppState.addEventListener('change', (next: AppStateStatus) => {
    if (next === 'active') checkStoreVersion();
  });
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  const stop = onRecordingBusyChange(fn);
  return () => {
    listeners.delete(fn);
    stop();
  };
}

/** What to show now. Starts the checks the first time it's used. */
export function useStorePrompt(): StorePrompt {
  useEffect(start, []);
  return useSyncExternalStore(subscribe, storePrompt, storePrompt);
}
