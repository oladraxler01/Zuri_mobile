import { AppState, Platform, type AppStateStatus } from 'react-native';
import { API_BASE } from '@/services/api-config';
import { apiRequest, currentUser, requireAccessToken } from '@/services/api-client';
import { currentDeviceId, deviceIdReady } from '@/services/device-id';

/**
 * Live sync between the student's devices (sync service).
 *
 *   WebSocket  /api/v1/ws?token=…&device_id=…&device_type=…
 *              ← { type: "event", payload: { event_type, data } }   (pushed to all the user's connections)
 *              → { type: "ping" } every 25 s                         ← { type: "pong" }
 *   POST       /api/v1/events { event_type, event_name, payload }  stored + pushed to the user's devices
 *
 * Two kinds of area:
 * - `materials`, `courses` and `profile`: the backend doesn't announce these, so after a
 *   change a phone announces e.g. "materials.changed" itself (announceChange).
 * - Phase 3 areas (`conversations`, `planner`, `feed`, `research`, `progress`):
 *   the server announces every write itself, with the writer's X-Device-ID,
 *   so the phone never posts events for them.
 *
 * Each event carries the sender's device_id, so a phone ignores its own.
 * After (re)connecting, every area re-syncs once in case something was missed
 * while offline.
 */

/** Areas the phone announces itself. */
export type AnnouncedArea = 'materials' | 'courses' | 'profile';
/** Areas the server announces (Phase 3). */
export type ServerArea = 'conversations' | 'planner' | 'feed' | 'research' | 'progress';
export type SyncArea = AnnouncedArea | ServerArea;

export const SYNC_AREAS: SyncArea[] = ['materials', 'courses', 'profile', 'conversations', 'planner', 'feed', 'research', 'progress'];

/** `data` of a server-published `<area>.changed` event. Absent on a reconnect catch-up. */
export interface SyncEventData {
  area?: string;
  op?: 'upsert' | 'delete' | 'reset' | string;
  ids?: string[];
  device_id?: string;
  at?: string;
}

const handlers = new Map<SyncArea, Set<(data?: SyncEventData) => void>>();

/** Run `fn` when another device changes this area (and after reconnecting). Returns an unsubscribe. */
export function onRemoteChange(area: SyncArea, fn: (data?: SyncEventData) => void): () => void {
  if (!handlers.has(area)) handlers.set(area, new Set());
  handlers.get(area)!.add(fn);
  return () => {
    handlers.get(area)?.delete(fn);
  };
}

const run = (area: SyncArea, data?: SyncEventData) =>
  handlers.get(area)?.forEach((fn) => {
    try {
      fn(data);
    } catch (e) {
      console.warn('[sync] handler failed', e);
    }
  });

/**
 * Handle one message from the socket. Exported for tests.
 * Ignores anything that isn't an `<area>.changed` event for a known area, and
 * events this device caused itself.
 */
export function handleSocketMessage(raw: string, ownDeviceId = currentDeviceId()): SyncArea | null {
  let msg: any;
  try {
    msg = JSON.parse(raw);
  } catch {
    return null; // not JSON
  }
  if (msg?.type !== 'event') return null;
  const type: string = msg.payload?.event_type ?? '';
  const data: SyncEventData | undefined = msg.payload?.data && typeof msg.payload.data === 'object' ? msg.payload.data : undefined;
  const from = data?.device_id;
  if (from && from === ownDeviceId) return null; // our own change
  const m = /^([a-z]+)\.changed$/.exec(type);
  const area = m?.[1] as SyncArea | undefined;
  if (!area || !SYNC_AREAS.includes(area)) return null;
  run(area, data);
  return area;
}

/** Re-sync every area (after (re)connecting). Exported for tests. */
export function catchUpAll() {
  SYNC_AREAS.forEach((a) => run(a));
}

// ─── Announcing changes ──────────────────────────────────────────

const pending = new Map<SyncArea, ReturnType<typeof setTimeout>>();

/** Tell the user's other devices that this area changed (debounced 2 s; never throws). */
export function announceChange(area: AnnouncedArea) {
  if (!currentUser()) return;
  const t = pending.get(area);
  if (t) clearTimeout(t);
  pending.set(
    area,
    setTimeout(async () => {
      pending.delete(area);
      try {
        const deviceId = await deviceIdReady;
        await apiRequest('/events', {
          method: 'POST',
          timeoutMs: 10_000,
          body: { event_type: `${area}.changed`, event_name: `${area}.changed`, payload: { device_id: deviceId, at: new Date().toISOString() } },
        });
      } catch (e) {
        console.warn('[sync] could not announce change', e);
      }
    }, 2000)
  );
}

// ─── The live connection ─────────────────────────────────────────

let socket: WebSocket | null = null;
let pingTimer: ReturnType<typeof setInterval> | null = null;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retries = 0;
let wanted = false;
// currentState can be null before the app has reported one; treat that as active.
let appState: AppStateStatus = (AppState.currentState as AppStateStatus | null) ?? 'active';

function cleanup() {
  if (pingTimer) clearInterval(pingTimer);
  pingTimer = null;
  if (socket) {
    socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
    try {
      socket.close();
    } catch {
      // already closed
    }
  }
  socket = null;
}

async function connect() {
  if (!wanted || socket || appState !== 'active' || !currentUser()) return;
  try {
    const deviceId = await deviceIdReady;
    const token = await requireAccessToken();
    // Signed out, left the app or connected already while that was on its way.
    if (!wanted || socket || appState !== 'active') return;
    const url =
      `${API_BASE.replace(/^http/, 'ws')}/ws?` +
      `token=${encodeURIComponent(token)}&device_id=${encodeURIComponent(deviceId)}&device_type=${Platform.OS}`;
    const ws = new WebSocket(url);
    socket = ws;
    ws.onopen = () => {
      retries = 0;
      pingTimer = setInterval(() => {
        try {
          ws.send(JSON.stringify({ type: 'ping', timestamp: new Date().toISOString(), payload: {} }));
        } catch {
          // reconnect via onclose
        }
      }, 25_000);
      // Catch up on anything missed while disconnected.
      catchUpAll();
    };
    ws.onmessage = (e) => {
      handleSocketMessage(String(e.data), deviceId);
    };
    ws.onclose = () => {
      cleanup();
      scheduleReconnect();
    };
    ws.onerror = () => {
      // onclose follows
    };
  } catch {
    cleanup();
    scheduleReconnect();
  }
}

function scheduleReconnect() {
  if (!wanted || retryTimer) return;
  const delay = Math.min(60_000, 2000 * 2 ** Math.min(retries, 5));
  retries += 1;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    connect();
  }, delay);
}

AppState.addEventListener('change', (next) => {
  appState = next;
  if (next === 'active') connect();
  else cleanup(); // the OS would drop it in the background anyway
});

/** Keep a live connection while signed in and the app is open. */
export function startDeviceSync() {
  wanted = true;
  connect();
}

/** Close the connection (sign-out). */
export function stopDeviceSync() {
  wanted = false;
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  cleanup();
}
