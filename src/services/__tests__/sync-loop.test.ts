import type AsyncStorageModule from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async () => null),
  setItemAsync: jest.fn(async () => {}),
  deleteItemAsync: jest.fn(async () => {}),
}));

type Api = typeof import('../api-client');
type FlagsModule = typeof import('../feature-flags');

const user = { id: 'u1', email: 'a@b.c', role: 'student', first_name: 'Ada' };
const session = (over = {}) => ({
  access_token: 'a',
  refresh_token: 'r',
  expires_at: new Date(Date.now() + 3600_000).toISOString(),
  user,
  ...over,
});
const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

let AsyncStorage: typeof AsyncStorageModule;
let api: Api;
let flagsOnServer: Record<string, boolean>;
let calls: string[];

beforeEach(async () => {
  jest.resetModules(); // a fresh app start, with empty storage
  AsyncStorage = require('@react-native-async-storage/async-storage');
  await AsyncStorage.clear();
  flagsOnServer = { home_bento: true };
  calls = [];
  (globalThis as any).fetch = jest.fn(async (url: string) => {
    calls.push(String(url));
    const body = String(url).includes('/auth/refresh') ? { data: session() } : flagsOnServer;
    return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify(body) };
  });
  api = require('../api-client');
});

describe('the sign-in signal', () => {
  it('stays quiet when the profile is refreshed, so a sync that refreshes it cannot restart itself', async () => {
    await api.saveSession(session());
    const syncs = jest.fn();
    const shown = jest.fn();
    api.onAuthChange(syncs);
    api.onUserChange(shown);

    await api.updateStoredUser({ ...user }); // nothing new
    expect(shown).not.toHaveBeenCalled();

    await api.updateStoredUser({ ...user, first_name: 'Adaeze' });
    expect(shown).toHaveBeenCalledWith(expect.objectContaining({ first_name: 'Adaeze' }));
    expect(syncs).not.toHaveBeenCalled();
  });

  it('stays quiet when the token is renewed', async () => {
    await api.saveSession(session({ expires_at: new Date(Date.now() - 1000).toISOString() }));
    const syncs = jest.fn();
    api.onAuthChange(syncs);
    await api.apiRequest('/anything');
    expect(calls.some((c) => c.includes('/auth/refresh'))).toBe(true);
    expect(syncs).not.toHaveBeenCalled();
  });

  it('fires on sign-in and sign-out', async () => {
    const syncs = jest.fn();
    api.onAuthChange(syncs);
    await api.saveSession(session());
    await api.clearSession();
    expect(syncs.mock.calls.map(([u]) => u?.id ?? null)).toEqual(['u1', null]);
  });
});

describe('feature flags', () => {
  it('keep their value through a profile refresh (the Home flipped between designs)', async () => {
    const flags: FlagsModule = require('../feature-flags');
    await api.saveSession(session());
    await settle();
    expect(flags.isOn('home_bento')).toBe(true);
    const before = calls.length;

    await api.updateStoredUser({ ...user, first_name: 'Adaeze' });
    expect(flags.isOn('home_bento')).toBe(true);
    await settle();
    expect(calls.length).toBe(before);
  });

  it('open with the last answer when the server cannot be reached', async () => {
    await AsyncStorage.setItem('zuri.flags.v1', JSON.stringify({ userId: 'u1', flags: { home_bento: true } }));
    (globalThis as any).fetch = jest.fn(async () => {
      throw new Error('offline');
    });
    const flags: FlagsModule = require('../feature-flags');
    await api.saveSession(session());
    await settle();
    expect(flags.isOn('home_bento')).toBe(true);
  });

  it('never carry over to another account', async () => {
    const flags: FlagsModule = require('../feature-flags');
    await api.saveSession(session());
    await settle();
    flagsOnServer = {};
    await api.saveSession(session({ user: { ...user, id: 'u2' } }));
    expect(flags.isOn('home_bento')).toBe(false);
    await settle();
    expect(flags.isOn('home_bento')).toBe(false);
    await api.clearSession();
    expect(flags.isOn('home_bento')).toBe(false);
  });
});
