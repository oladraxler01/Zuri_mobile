import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE } from '@/services/api-config';
import { onReset, resetKeepsSignIn } from '@/utils/reset';
import { claimLocalData } from '@/utils/account-owner';
import { noteQuotaExhausted, noteQuotaHeaders, QUOTA_EXHAUSTED_MESSAGE } from '@/services/ai-quota';
import { fetch as expoFetch } from 'expo/fetch';
import Constants from 'expo-constants';
import { deviceIdReady } from '@/services/device-id';
import { noteVersionRefused } from '@/services/store-update';

/** Sent with every request so the server can turn away app versions it no longer supports. */
export const APP_HEADERS: Record<string, string> = {
  'X-Client-Type': 'mobile',
  // The gateway already allows this header (CORS), so the web app keeps working.
  'X-Client-Version': `${Constants?.expoConfig?.version ?? 'unknown'} (${Platform.OS})`,
};

/**
 * One place for every call to the Zuri API gateway.
 *
 * - Adds `Authorization: Bearer <access token>` to signed-in requests.
 * - Access tokens live ~15 minutes. Before one expires (or when the server
 *   answers 401) we swap the refresh token for a new pair. The server rotates
 *   refresh tokens, so the new one is always saved.
 * - Tokens are kept in the phone's secure storage (Keychain / Keystore).
 *   The web build has no secure storage and falls back to AsyncStorage.
 */

// ─── Errors ──────────────────────────────────────────────────────

/**
 * Errors the app reacts to differently:
 * - network: no connection → wait and retry when back online
 * - session-expired (401), update-required (426), maintenance (503) → full-screen status
 * - still-processing: uploaded, but the server hasn't finished yet → check again later
 * - server: anything else → show the message / "try again"
 */
export type ApiErrorKind =
  | 'network'
  | 'server'
  | 'session-expired'
  | 'update-required'
  | 'maintenance'
  | 'still-processing';

export class ApiError extends Error {
  kind: ApiErrorKind;
  status?: number;
  /** Machine-readable code from the server, e.g. EMAIL_NOT_VERIFIED */
  code?: string;
  /** The parsed error body, for callers that need extra fields (e.g. user_id). */
  body?: any;
  constructor(kind: ApiErrorKind, message: string, extra?: { status?: number; code?: string; body?: any }) {
    super(message);
    this.kind = kind;
    this.status = extra?.status;
    this.code = extra?.code;
    this.body = extra?.body;
  }
}

export function errorForStatus(status: number, serverMessage?: string, body?: any): ApiError {
  const code = typeof body?.code === 'string' ? body.code : typeof body?.error?.code === 'string' ? body.error.code : undefined;
  const extra = { status, code, body };
  if (status === 401) return new ApiError('session-expired', 'Your session has expired. Please sign in again.', extra);
  if (status === 426) {
    noteVersionRefused();
    return new ApiError('update-required', 'A newer version of the app is required.', extra);
  }
  if (status === 503) return new ApiError('maintenance', 'The service is down for maintenance.', extra);
  if (status === 429 && /quota/i.test(serverMessage ?? '')) {
    noteQuotaExhausted();
    return new ApiError('server', QUOTA_EXHAUSTED_MESSAGE(), extra);
  }
  if (status === 429) return new ApiError('server', 'Too many requests at once. Wait a minute and try again.', extra);
  return new ApiError('server', serverMessage || `The server had a problem (${status}). Please try again.`, extra);
}

/** Zuri said no for good, so asking again won't help. Anything else (no connection, busy, a fault there) may pass. */
export const isRefused = (e: unknown): boolean =>
  e instanceof ApiError && e.kind === 'server' && !!e.status && e.status < 500 && e.status !== 429;

// ─── Tokens ──────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  timezone?: string;
  email_verified?: boolean;
  /** false for Google / Apple accounts that never set a password */
  has_password?: boolean;
  created_at?: string;
  /** When onboarding first finished (null: not yet). Absent from servers before this field existed. */
  onboarded_at?: string | null;
  /** The app onboarding chose: student | lecturer | institution (null: not yet). */
  onboarding_role?: string | null;
  /** Profile fields (PUT /users/me); absent until set. */
  first_name?: string;
  last_name?: string;
  full_name?: string;
  school?: string;
  department?: string;
  academic_level?: string;
}

interface StoredAuth {
  accessToken: string;
  refreshToken: string;
  /** ms since epoch */
  expiresAt: number;
  user: AuthUser;
}

const AUTH_KEY = 'zuri.auth.v1';
const useSecureStore = Platform.OS !== 'web';

let auth: StoredAuth | null = null;
/** Counts sign-ins. Whatever started under one sign-in must not change the next. */
let signIn = 0;
export const currentSignIn = () => signIn;

/**
 * For work of several steps: call it at the start, and the check it returns before each next step. On a shared
 * phone someone else may have signed in meanwhile, and one student's work must never land in another's account.
 */
export function sameStudent(): () => void {
  const id = auth?.user.id;
  return () => {
    if (auth?.user.id !== id) throw new ApiError('network', 'You signed out before this was finished.');
  };
}
let loadPromise: Promise<StoredAuth | null> | null = null;
const listeners = new Set<(user: AuthUser | null) => void>();
const userListeners = new Set<(user: AuthUser | null) => void>();

function notifyUser() {
  userListeners.forEach((fn) => fn(auth?.user ?? null));
}

/**
 * Called when someone signs in, switches school or signs out (or the session is lost).
 * NOT called when the app renews its token or refreshes the saved profile: syncs start
 * from here and refresh the profile themselves, so that would go round for ever.
 */
export function onAuthChange(fn: (user: AuthUser | null) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Like onAuthChange, and also when the saved details of the same user change. For showing them; never sync from here. */
export function onUserChange(fn: (user: AuthUser | null) => void): () => void {
  userListeners.add(fn);
  return () => {
    userListeners.delete(fn);
  };
}

async function readStored(): Promise<StoredAuth | null> {
  try {
    const raw = useSecureStore ? await SecureStore.getItemAsync(AUTH_KEY) : await AsyncStorage.getItem(AUTH_KEY);
    return raw ? (JSON.parse(raw) as StoredAuth) : null;
  } catch {
    return null;
  }
}

async function writeStored(value: StoredAuth | null): Promise<void> {
  try {
    if (value) {
      const raw = JSON.stringify(value);
      if (useSecureStore) await SecureStore.setItemAsync(AUTH_KEY, raw);
      else await AsyncStorage.setItem(AUTH_KEY, raw);
    } else if (useSecureStore) {
      await SecureStore.deleteItemAsync(AUTH_KEY);
    } else {
      await AsyncStorage.removeItem(AUTH_KEY);
    }
  } catch (e) {
    console.warn('Could not save sign-in', e);
  }
}

/** Read saved tokens once at start-up. */
export function loadAuth(): Promise<StoredAuth | null> {
  if (!loadPromise) {
    loadPromise = readStored().then((saved) => {
      auth = saved;
      return saved;
    });
  }
  return loadPromise;
}

export function currentUser(): AuthUser | null {
  return auth?.user ?? null;
}

export function getRefreshToken(): string | null {
  return auth?.refreshToken ?? null;
}

/**
 * Save the token pair the server returned from login or a school switch, and tell the app.
 * What another account left on this phone goes first: once the app knows who signed in, everything that
 * syncs starts sending. `freshStart` says that something was cleared.
 */
export async function saveSession(data: any): Promise<{ user: AuthUser; freshStart: boolean }> {
  signIn += 1;
  const id = data.user?.id ?? auth?.user?.id;
  if (auth && id !== auth.user?.id) {
    // Nobody, until it's theirs: a request of the last student's would fill the phone again behind the clearing.
    auth = null;
    loadPromise = Promise.resolve(null);
  }
  const freshStart = id ? await claimLocalData(id).catch(() => false) : false;
  const user = await storeTokens(data);
  listeners.forEach((fn) => fn(user));
  return { user, freshStart };
}

async function storeTokens(data: any): Promise<AuthUser> {
  const expiresAt = Date.parse(data?.expires_at) || Date.now() + 14 * 60 * 1000;
  auth = {
    accessToken: String(data.access_token),
    refreshToken: String(data.refresh_token),
    expiresAt,
    // Some token responses (e.g. switch-institution) may not repeat the user: keep the one we have.
    user: data.user ?? auth?.user,
  };
  loadPromise = Promise.resolve(auth);
  const user = auth.user;
  await writeStored(auth);
  notifyUser();
  return user;
}

/** Replace the saved user (e.g. after GET /users/me or an onboarding update); the tokens stay. */
export async function updateStoredUser(user: AuthUser): Promise<void> {
  if (!auth || auth.user?.id !== user.id) return;
  const saved = auth.user;
  const changed = (Object.keys(user) as (keyof AuthUser)[]).some((k) => JSON.stringify(user[k]) !== JSON.stringify(saved[k]));
  if (!changed) return;
  auth = { ...auth, user: { ...saved, ...user } };
  loadPromise = Promise.resolve(auth);
  await writeStored(auth);
  notifyUser();
}

/** Signs out on this phone. With `only`, just when that sign-in is still the current one. */
export async function clearSession(only = signIn): Promise<void> {
  if (only !== signIn) return;
  signIn += 1;
  auth = null;
  loadPromise = Promise.resolve(null);
  await writeStored(null);
  notifyUser();
  listeners.forEach((fn) => fn(null));
}

// "Delete all my data" also signs out on this device.
onReset(() => {
  if (!resetKeepsSignIn()) clearSession();
});

let refreshing: Promise<boolean> | null = null;

/** Swap the refresh token for a new pair. Only one refresh runs at a time. */
function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      const refreshToken = auth?.refreshToken;
      if (!refreshToken) return false;
      const mine = signIn;
      const res = await rawFetch('/auth/refresh', { method: 'POST', body: { refresh_token: refreshToken } });
      if (mine !== signIn) return false; // signed out, or someone else signed in, while this was on its way
      if (res.ok && res.json?.data?.access_token) {
        await storeTokens(res.json.data);
        return true;
      }
      if (res.status === 401 || res.status === 400) {
        // Refresh token expired or revoked: the user must sign in again.
        await clearSession();
      }
      return false;
    })().finally(() => {
      refreshing = null;
    });
  }
  return refreshing;
}

async function accessToken(): Promise<string | null> {
  await loadAuth();
  if (!auth) return null;
  // Refresh a minute early so a request never goes out with a dying token.
  if (auth.expiresAt - 60_000 < Date.now()) await refreshSession();
  return auth?.accessToken ?? null;
}

/** For uploads that don't go through apiRequest: a valid token or a session-expired error. */
export async function requireAccessToken(): Promise<string> {
  const token = await accessToken();
  if (!token) throw new ApiError('session-expired', 'Please sign in to upload to Zuri.', { status: 401 });
  return token;
}

// ─── Requests ────────────────────────────────────────────────────

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | undefined>;
  /** Send the access token (default true). */
  auth?: boolean;
  timeoutMs?: number;
  /** Extra headers, e.g. { 'Idempotency-Key': localId } so a retried create never duplicates. */
  headers?: Record<string, string>;
}

interface RawResult {
  ok: boolean;
  status: number;
  json: any;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  const qs = query
    ? Object.entries(query)
        .filter(([, v]) => v !== undefined)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v!)}`)
        .join('&')
    : '';
  return `${API_BASE}${path}${qs ? `?${qs}` : ''}`;
}

async function rawFetch(path: string, opts: RequestOptions, token?: string | null): Promise<RawResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 20_000);
  const headers: Record<string, string> = { Accept: 'application/json', ...APP_HEADERS, ...opts.headers };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  // Every write names this phone, so the server's sync event lets it ignore its own change.
  if ((opts.method ?? 'GET') !== 'GET') headers['X-Device-ID'] = await deviceIdReady;
  try {
    const res = await fetch(buildUrl(path, opts.query), {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: controller.signal,
    });
    // The gateway reports the daily AI allowance on every /ai/* answer.
    noteQuotaHeaders(res.headers);
    const text = await res.text();
    // Zuri never answers with a web page: this is the Wi-Fi's own, asking for a sign-in. Taken for an answer,
    // it would count waiting work as saved.
    if (res.status < 500 && /^\s*</.test(text)) {
      throw new ApiError('network', 'This Wi-Fi isn’t letting Zuri through. Sign in to it in your browser, or use your data.');
    }
    let json: any = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    return { ok: res.ok, status: res.status, json };
  } catch (e) {
    if (e instanceof ApiError) throw e;
    const aborted = e instanceof Error && e.name === 'AbortError';
    throw new ApiError(
      'network',
      aborted ? 'The server took too long to answer. Please try again.' : 'No connection. Check your internet and try again.'
    );
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The readable message in an error body. Understands our gateway's shapes
 * ({ message }, { error: { message } }, { error: "…" }) and FastAPI's:
 * { detail: "…" }, { detail: { message } } and validation errors
 * { detail: [{ loc: ["body", "email"], msg: "…" }] }, which read "Email: …".
 */
export function messageFrom(json: any): string | undefined {
  const d = json?.detail;
  const m =
    json?.message ??
    json?.error?.message ??
    d?.message ??
    (typeof json?.error === 'string' ? json.error : undefined) ??
    (typeof d === 'string' ? d : undefined) ??
    (Array.isArray(d) ? validationMessage(d) : undefined);
  return typeof m === 'string' && m.trim() ? m.trim() : undefined;
}

function validationMessage(items: any[]): string | undefined {
  const first = items.find((x) => typeof x?.msg === 'string');
  if (!first) return undefined;
  const loc: unknown[] = Array.isArray(first.loc) ? first.loc : [];
  const field = [...loc].reverse().find((p) => typeof p === 'string' && !['body', 'query', 'path', 'header'].includes(p as string));
  const msg = String(first.msg).replace(/^Value error, /, '');
  if (typeof field !== 'string') return msg;
  const name = field.replace(/_/g, ' ');
  return `${name[0].toUpperCase()}${name.slice(1)}: ${msg}`;
}

/**
 * Call a Server-Sent Events endpoint (e.g. POST /ai/execute/stream) and hand
 * each event to onEvent as it arrives: onEvent('token', { token }) … Uses
 * expo/fetch, whose response body can be read as a stream on iOS, Android and web.
 * Same sign-in handling as apiRequest (refresh once on 401). Throws ApiError.
 * `signal` stops the stream (the Stop button): reading ends quietly and the call
 * returns, so the caller keeps what arrived. Check `signal.aborted` after a throw.
 */
export async function apiStream(
  path: string,
  body: unknown,
  onEvent: (event: string, data: any) => void,
  timeoutMs = 120_000,
  signal?: AbortSignal
): Promise<void> {
  const open = async (token: string | null) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    if (signal) {
      if (signal.aborted) controller.abort();
      else signal.addEventListener('abort', () => controller.abort(), { once: true });
    }
    try {
      const res = await expoFetch(buildUrl(path), {
        method: 'POST',
        headers: {
          Accept: 'text/event-stream',
          'Content-Type': 'application/json',
          ...APP_HEADERS,
          'X-Device-ID': await deviceIdReady,
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      return { res, done: () => clearTimeout(timer) };
    } catch (e) {
      clearTimeout(timer);
      const aborted = e instanceof Error && e.name === 'AbortError';
      throw new ApiError('network', aborted ? 'The server took too long to answer. Please try again.' : 'No connection. Check your internet and try again.');
    }
  };

  let token = await accessToken();
  if (!token) throw new ApiError('session-expired', 'Please sign in to continue.', { status: 401 });
  let { res, done } = await open(token);
  if (res.status === 401 && (await refreshSession())) {
    done();
    token = auth?.accessToken ?? null;
    ({ res, done } = await open(token));
  }
  noteQuotaHeaders(res.headers as unknown as Headers);
  try {
    if (!res.ok) {
      const text = await res.text();
      let json: any = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      throw errorForStatus(res.status, messageFrom(json), json);
    }
    if (!res.body) throw new ApiError('server', 'Streaming isn’t available here.');

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const flush = (block: string) => {
      let event = 'message';
      const data: string[] = [];
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data.push(line.slice(5).trimStart());
      }
      if (!data.length) return;
      const raw = data.join('\n');
      let parsed: any = raw;
      try {
        parsed = JSON.parse(raw);
      } catch {
        // plain-text data
      }
      onEvent(event, parsed);
    };
    while (true) {
      let chunk: { value?: Uint8Array; done: boolean };
      try {
        chunk = await reader.read();
      } catch (e) {
        if (signal?.aborted) return; // stopped by the student: keep what arrived
        throw e;
      }
      const { value, done: finished } = chunk;
      if (finished || signal?.aborted) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      let cut: number;
      while ((cut = buffer.indexOf('\n\n')) >= 0) {
        flush(buffer.slice(0, cut));
        buffer = buffer.slice(cut + 2);
      }
    }
    if (buffer.trim()) flush(buffer);
  } finally {
    done();
  }
}

/**
 * Call the API and return the parsed JSON body.
 * Throws ApiError on failure; on a 401 it refreshes the token and retries once.
 */
export async function apiRequest<T = any>(path: string, opts: RequestOptions = {}): Promise<T> {
  const sendAuth = opts.auth !== false;
  if (sendAuth) await loadAuth();
  const check = sameStudent();
  let token = sendAuth ? await accessToken() : null;
  if (sendAuth && !token) throw new ApiError('session-expired', 'Please sign in to continue.', { status: 401 });
  if (sendAuth) check();

  let res = await rawFetch(path, opts, token);
  if (res.status === 401 && sendAuth && (await refreshSession())) {
    check();
    token = auth?.accessToken ?? null;
    res = await rawFetch(path, opts, token);
  }
  // What one student asked for is never handed to the next one's phone.
  if (sendAuth) check();
  if (!res.ok) {
    // Without a token (login, verify…) a 401 means wrong details, not an expired session.
    if (res.status === 401 && !sendAuth) {
      throw new ApiError('server', messageFrom(res.json) || 'Those details didn’t work. Please try again.', {
        status: 401,
        body: res.json,
      });
    }
    throw errorForStatus(res.status, messageFrom(res.json), res.json);
  }
  return res.json as T;
}
