/** One phone, several sign-ins: nothing from one may reach the next. */
import type AsyncStorageModule from '@react-native-async-storage/async-storage';

jest.mock('expo-secure-store', () => {
  let v: string | null = null;
  return { getItemAsync: async () => v, setItemAsync: async (_: string, x: string) => void (v = x), deleteItemAsync: async () => void (v = null) };
});

const tokens = (id: string, over = {}) => ({
  access_token: `access-${id}`,
  refresh_token: `refresh-${id}`,
  expires_at: new Date(Date.now() + 3600_000).toISOString(),
  user: { id, email: `${id}@x.y`, role: 'student' },
  ...over,
});
const answer = (status: number, body: unknown) => ({ ok: status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(body) });

let AsyncStorage: typeof AsyncStorageModule;
let api: typeof import('../api-client');
let authApi: typeof import('../auth-api');
let owner: typeof import('../../utils/account-owner');
/** Answers wait here until the test lets them go. */
let held: { url: string; go: (status: number, body: unknown) => void }[];

beforeEach(async () => {
  jest.resetModules();
  AsyncStorage = require('@react-native-async-storage/async-storage');
  await AsyncStorage.clear();
  held = [];
  (globalThis as any).fetch = jest.fn((url: string) => new Promise((res) => held.push({ url: String(url), go: (s, b) => res(answer(s, b)) })));
  api = require('../api-client');
  authApi = require('../auth-api');
  owner = require('../../utils/account-owner');
  await api.clearSession();
});
const settle = () => new Promise((r) => setTimeout(r, 80));
const request = async (path: string) => {
  for (let i = 0; i < 50; i++) {
    const at = held.findIndex((h) => h.url.includes(path));
    if (at >= 0) return held.splice(at, 1)[0];
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`${path} was never asked`);
};

it('the last student’s data is gone before anything hears who signed in', async () => {
  await api.saveSession(tokens('ada'));
  await AsyncStorage.setItem('lexi.recent-searches.v1', '["ada’s"]');
  await api.clearSession();
  const seen: unknown[] = [];
  const looks: Promise<unknown>[] = [];
  api.onUserChange((u) => u?.id === 'bola' && looks.push(AsyncStorage.getItem('lexi.recent-searches.v1').then((v) => seen.push(v))));
  api.onAuthChange((u) => u && looks.push(owner.localDataOwner().then((o) => seen.push(o))));
  expect((await api.saveSession(tokens('bola'))).freshStart).toBe(true);
  await Promise.all(looks);
  expect(seen).toEqual([null, 'bola']);
});

it('signing out while the sign-in is being renewed stays signed out', async () => {
  await api.saveSession(tokens('ada', { expires_at: new Date(Date.now() - 1000).toISOString() }));
  const call = api.apiRequest('/x').catch(() => {});
  const renew = await request('/auth/refresh');
  await api.clearSession();
  renew.go(200, { data: tokens('ada') });
  await settle();
  held.forEach((h) => h.go(401, {}));
  await call;
  expect(api.currentUser()).toBeNull();
});

it('a slow sign-out doesn’t end the next student’s sign-in', async () => {
  await api.saveSession(tokens('ada'));
  const out = authApi.logout();
  const slow = await request('/auth/logout');
  await api.saveSession(tokens('bola'));
  slow.go(200, {});
  await out;
  expect(api.currentUser()?.id).toBe('bola');
});

it('a late “no longer valid” for the old sign-in doesn’t end the new one', async () => {
  await api.saveSession(tokens('ada', { expires_at: new Date(Date.now() - 1000).toISOString() }));
  const call = api.apiRequest('/x').catch(() => {});
  const renew = await request('/auth/refresh');
  await api.saveSession(tokens('bola'));
  renew.go(401, {});
  await settle();
  held.forEach((h) => h.go(200, {}));
  await call;
  expect(api.currentUser()?.id).toBe('bola');
});

it('nobody is signed in while the last student’s data is being cleared', async () => {
  await api.saveSession(tokens('ada'));
  await AsyncStorage.setItem('lexi.recent-searches.v1', '["ada’s"]');
  const during: unknown[] = [];
  const { onReset } = require('../../utils/reset');
  onReset(() => during.push(api.currentUser()));
  await api.saveSession(tokens('bola'));
  expect(during).toEqual([null]);
  expect(api.currentUser()?.id).toBe('bola');
});

it('an answer for the last student is not handed to the next', async () => {
  await api.saveSession(tokens('ada'));
  const list = api.apiRequest('/academic/courses').then(() => 'given', (e) => e.kind);
  const asked = await request('/academic/courses');
  await api.saveSession(tokens('bola'));
  asked.go(200, [{ id: 'ada’s course' }]);
  expect(await list).toBe('network');
});

it('the Wi-Fi’s own sign-in page is not an answer from Zuri', async () => {
  await api.saveSession(tokens('ada'));
  (globalThis as any).fetch = async () => ({ ...answer(200, null), text: async () => '\n<!doctype html><title>Campus Wi-Fi</title>' });
  await expect(api.apiRequest('/academic/courses/x', { method: 'DELETE' })).rejects.toMatchObject({ kind: 'network' });
});

it('not knowing whether something is on is not the same as off', async () => {
  const flags = require('../feature-flags') as typeof import('../feature-flags');
  await api.saveSession(tokens('ada'));
  (globalThis as any).fetch = async () => answer(503, { message: 'down' });
  await expect(flags.askFlag('onboarding_v1')).rejects.toMatchObject({ kind: 'network' });
  (globalThis as any).fetch = async () => answer(200, { onboarding_v1: true });
  await flags.loadFlags(true);
  expect(await flags.askFlag('onboarding_v1')).toBe(true);
  expect(await flags.askFlag('recording')).toBe(false);
});
