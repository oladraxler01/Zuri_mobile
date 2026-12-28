import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { apiRequest, currentUser } from '@/services/api-client';
import { loadJSON, removeKey, saveJSON } from '@/utils/storage';

/**
 * Notifications on the Zuri server (notification service; responses are NOT
 * wrapped in { data }).
 *
 *   GET    /notifications/preferences            → NotificationPrefs
 *   PUT    /notifications/preferences            { any NotificationPrefs field } → { message }
 *   POST   /notifications/devices/register       { device_token, device_type } → { message }
 *   DELETE /notifications/devices/:token         → { message }
 *   GET    /notifications/history?limit=50       → ServerNotification[]
 *
 * With the proactive_worker flag on, the server sends class reminders to registered
 * phones. A phone that couldn't register (Android builds before 1.3.1 (10) have no FCM)
 * keeps scheduling its own (services/notifications.ts), so nobody goes without:
 * see `usePushReady`. Deadline and study reminders are always scheduled on the phone.
 */

export interface NotificationPrefs {
  push_enabled: boolean;
  email_enabled: boolean;
  email_frequency?: string;
  quiet_hours_start?: number;
  quiet_hours_end?: number;
  timezone?: string;
  notify_on_quiz_completion: boolean;
  notify_on_streak_achievement: boolean;
  notify_on_goal_completion: boolean;
  notify_on_material_processed: boolean;
  notify_on_study_reminder: boolean;
}

export interface ServerNotification {
  id: string;
  notification_type: string;
  channel: string;
  title: string;
  body: string;
  data?: Record<string, unknown> | null;
  sent_at: string;
  opened_at?: string | null;
}

export async function getPreferences(): Promise<NotificationPrefs> {
  return apiRequest<NotificationPrefs>('/notifications/preferences');
}

export async function savePreferences(patch: Partial<NotificationPrefs>): Promise<void> {
  await apiRequest('/notifications/preferences', { method: 'PUT', body: patch });
}

export async function getHistory(limit = 50): Promise<ServerNotification[]> {
  const res = await apiRequest<ServerNotification[] | null>('/notifications/history', { query: { limit: String(limit) } });
  return res ?? [];
}

// ─── This phone ──────────────────────────────────────────────────

const DEVICE_KEY = 'zuri.push.device.v1';

/** Whether the server can reach this phone for the signed-in student. */
let pushReady = false;
const pushListeners = new Set<(on: boolean) => void>();

function setPushReady(on: boolean) {
  if (on === pushReady) return;
  pushReady = on;
  pushListeners.forEach((fn) => fn(on));
}

/** React hook: true once this phone is registered for server pushes. */
export function usePushReady(): boolean {
  const [on, setOn] = useState(pushReady);
  useEffect(() => {
    pushListeners.add(setOn);
    setOn(pushReady); // may have changed since the first render
    return () => {
      pushListeners.delete(setOn);
    };
  }, []);
  return on;
}

/**
 * Register this phone for server pushes. Needs notification permission and a
 * development/production build (Expo Go and the web can't give a device token).
 * Uses the native FCM/APNs token, which is what the server's sender expects.
 * Never throws.
 */
export async function registerThisDevice(): Promise<'registered' | 'no-permission' | 'unsupported' | 'failed'> {
  const userId = currentUser()?.id;
  if (Platform.OS === 'web' || !userId) return 'unsupported';
  // Someone else may have signed in while this ran: their own call decides then.
  const ready = (on: boolean) => {
    if (currentUser()?.id === userId) setPushReady(on);
  };
  let known = false;
  try {
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) {
      ready(false);
      return 'no-permission';
    }
    const saved = await loadJSON<{ token: string; userId: string }>(DEVICE_KEY);
    // Registered on an earlier visit: still true when this one is offline.
    known = !!saved?.token && saved.userId === userId;
    ready(known);
    const { data } = await Notifications.getDevicePushTokenAsync();
    const token = typeof data === 'string' ? data : JSON.stringify(data);
    if (known && saved?.token === token) return 'registered';
    known = false; // a new token: the server can't reach this phone until it has it
    await apiRequest('/notifications/devices/register', {
      method: 'POST',
      body: { device_token: token, device_type: Platform.OS },
    });
    await saveJSON(DEVICE_KEY, { token, userId });
    ready(true);
    return 'registered';
  } catch (e) {
    ready(known);
    console.warn('[push] could not register this phone', e);
    return 'failed';
  }
}

/** Stop server pushes to this phone (before signing out). Never throws. */
export async function unregisterThisDevice(): Promise<void> {
  setPushReady(false);
  try {
    const saved = await loadJSON<{ token: string }>(DEVICE_KEY);
    if (!saved?.token) return;
    if (currentUser()) {
      await apiRequest(`/notifications/devices/${encodeURIComponent(saved.token)}`, { method: 'DELETE', timeoutMs: 5000 });
    }
    await removeKey(DEVICE_KEY);
  } catch (e) {
    console.warn('[push] could not unregister this phone', e);
  }
}
