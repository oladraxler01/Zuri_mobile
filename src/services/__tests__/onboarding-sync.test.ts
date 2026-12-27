import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError, apiRequest, currentUser, saveSession, type AuthUser } from '../api-client';
import { destinationAfterSignIn, rememberRole, roleForOnboardedUser } from '../account-role';
import { listMemberships } from '../membership-api';
import { flushOnboarding, healOnboarding, markOnboarded, onboardingAtStart, pendingKey, serverKnowsOnboarding } from '../onboarding-sync';
import { FEATURES } from '@/constants/features';

// Every app open, as before the student-only launch. The lock has its own tests (student-only-launch.test.tsx).
beforeEach(() => {
  FEATURES.studentOnlyLaunch = false;
});

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: jest.fn(async (k: string) => store.get(k) ?? null),
    setItemAsync: jest.fn(async (k: string, v: string) => void store.set(k, v)),
    deleteItemAsync: jest.fn(async (k: string) => void store.delete(k)),
  };
});
jest.mock('../membership-api', () => ({ listMemberships: jest.fn() }));
jest.mock('../api-client', () => {
  const actual = jest.requireActual('../api-client');
  return { ...actual, apiRequest: jest.fn() };
});

const api = apiRequest as jest.Mock;
const mockList = listMemberships as jest.Mock;
const user = (over: Partial<AuthUser> = {}): AuthUser => ({ id: 'u1', email: 'a@b.c', role: 'student', ...over });
const signIn = (u: AuthUser) => saveSession({ access_token: 'a', refresh_token: 'r', expires_at: new Date(Date.now() + 3600_000).toISOString(), user: u });
const puts = () => api.mock.calls.filter(([path, o]) => path === '/users/me/onboarding' && o?.method === 'PUT');

beforeEach(async () => {
  await AsyncStorage.clear();
  api.mockReset();
  mockList.mockReset().mockResolvedValue([]);
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('choosing the role for an account that finished onboarding', () => {
  it('uses the server role or memberships first, then onboarding_role', () => {
    const done = { onboarded_at: '2026-12-01T00:00:00Z' };
    expect(roleForOnboardedUser(user({ ...done, onboarding_role: 'student' }), [])).toBe('student');
    expect(roleForOnboardedUser(user({ ...done, onboarding_role: 'lecturer' }), [])).toBe('lecturer');
    expect(roleForOnboardedUser(user({ ...done, onboarding_role: 'student' }), [{ role: 'lecturer', status: 'pending' }])).toBe('lecturer');
    expect(roleForOnboardedUser(user({ ...done, role: 'institution_admin', onboarding_role: 'student' }), [])).toBe('institution');
  });

  it('never picks School Board from onboarding_role alone', () => {
    const u = user({ onboarded_at: '2026-12-01T00:00:00Z', onboarding_role: 'institution' });
    expect(roleForOnboardedUser(u, [])).toBeNull();
    expect(roleForOnboardedUser(u, [{ role: 'student', status: 'active' }])).toBe('student');
  });

  it('nothing when onboarding is not finished, or the server is older', () => {
    expect(roleForOnboardedUser(user({ onboarded_at: null, onboarding_role: 'student' }), [])).toBeNull();
    expect(roleForOnboardedUser(user(), [])).toBeNull();
    expect(serverKnowsOnboarding(user())).toBe(false);
    expect(serverKnowsOnboarding(user({ onboarded_at: null }))).toBe(true);
  });
});

describe('sign-in skips onboarding when the server says it is finished', () => {
  it('no role on this phone: opens the app for the server role', async () => {
    const dest = await destinationAfterSignIn(user({ onboarded_at: '2026-12-01T00:00:00Z', onboarding_role: 'student' }), {
      freshStart: true,
      lecturerSetUp: false,
    });
    expect(dest).toEqual({ role: 'student', href: '/(tabs)' });
  });

  it('lecturer onboarded elsewhere opens the lecturer app', async () => {
    const dest = await destinationAfterSignIn(user({ onboarded_at: '2026-12-01T00:00:00Z', onboarding_role: 'lecturer' }), {
      freshStart: false,
      lecturerSetUp: false,
    });
    expect(dest).toEqual({ role: 'lecturer', href: '/lecturer' });
  });

  it('a role on this phone keeps today\'s routing', async () => {
    await rememberRole('u1', 'student');
    const dest = await destinationAfterSignIn(user({ onboarded_at: '2026-12-01T00:00:00Z', onboarding_role: 'lecturer' }), {
      freshStart: false,
      lecturerSetUp: false,
    });
    expect(dest).toEqual({ role: 'student', href: '/(tabs)' });
  });

  it('an older server (no fields) keeps today\'s routing: onboarding', async () => {
    const dest = await destinationAfterSignIn(user(), { freshStart: true, lecturerSetUp: false });
    expect(dest).toEqual({ role: null, href: '/onboarding/institution' });
  });

  it('onboarding_role institution alone still goes through setup', async () => {
    const dest = await destinationAfterSignIn(user({ onboarded_at: '2026-12-01T00:00:00Z', onboarding_role: 'institution' }), {
      freshStart: true,
      lecturerSetUp: false,
    });
    expect(dest).toEqual({ role: null, href: '/onboarding/institution' });
  });
});

describe('finishing onboarding is saved on the server', () => {
  it('sends PUT /users/me/onboarding and stores the updated user', async () => {
    await signIn(user({ onboarded_at: null }));
    api.mockResolvedValue({ data: user({ onboarded_at: '2026-12-03T10:00:00Z', onboarding_role: 'student' }) });
    await markOnboarded('u1', 'student');
    expect(puts()).toEqual([['/users/me/onboarding', { method: 'PUT', body: { role: 'student' } }]]);
    expect(await AsyncStorage.getItem(pendingKey('u1'))).toBeNull();
    expect(currentUser()?.onboarded_at).toBe('2026-12-03T10:00:00Z');
  });

  it('offline: keeps a pending flag for the account and retries later', async () => {
    await signIn(user({ onboarded_at: null }));
    api.mockRejectedValueOnce(new ApiError('network', 'offline'));
    await markOnboarded('u1', 'lecturer');
    expect(await AsyncStorage.getItem(pendingKey('u1'))).toBe('lecturer');

    api.mockResolvedValue({ data: user({ onboarded_at: 'x', onboarding_role: 'lecturer' }) });
    await flushOnboarding(); // next start or reconnect
    expect(puts()).toHaveLength(2);
    expect(await AsyncStorage.getItem(pendingKey('u1'))).toBeNull();
  });

  it('an older server (404) keeps the flag, to retry once it is deployed', async () => {
    await signIn(user());
    api.mockRejectedValue(new ApiError('server', 'Not found', { status: 404 }));
    await markOnboarded('u1', 'student');
    expect(await AsyncStorage.getItem(pendingKey('u1'))).toBe('student');
    expect(currentUser()?.onboarded_at).toBeUndefined();
  });

  it("does not send one account's pending save as another account", async () => {
    await AsyncStorage.setItem(pendingKey('u1'), 'student');
    await signIn(user({ id: 'u2' }));
    await flushOnboarding();
    expect(puts()).toHaveLength(0);
  });
});

describe('self-heal', () => {
  it('a role on this phone but onboarded_at null on the server: sends the PUT once', async () => {
    await signIn(user({ onboarded_at: null }));
    api.mockResolvedValue({ data: user({ onboarded_at: 'x', onboarding_role: 'student' }) });
    await healOnboarding(currentUser(), 'student');
    await healOnboarding(currentUser(), 'student'); // the stored user now says finished
    expect(puts()).toHaveLength(1);
  });

  it('nothing on an older server (fields missing) or when already finished', async () => {
    await signIn(user());
    await healOnboarding(currentUser(), 'student');
    await signIn(user({ onboarded_at: 'x' }));
    await healOnboarding(currentUser(), 'student');
    expect(puts()).toHaveLength(0);
  });
});

describe('app start with a signed-in account', () => {
  it('no local role and finished on the server: returns the role to open', async () => {
    await signIn(user());
    api.mockImplementation(async (path) =>
      path === '/users/me' ? { data: user({ onboarded_at: 'x', onboarding_role: 'student' }) } : {}
    );
    expect(await onboardingAtStart(null)).toBe('student');
    expect(currentUser()?.onboarding_role).toBe('student');
  });

  it('a local role with the server not finished: heals, and opens nothing new', async () => {
    await signIn(user());
    api.mockImplementation(async (path) => (path === '/users/me' ? { data: user({ onboarded_at: null }) } : { data: user({ onboarded_at: 'x' }) }));
    expect(await onboardingAtStart('lecturer')).toBeNull();
    expect(puts()).toEqual([['/users/me/onboarding', { method: 'PUT', body: { role: 'lecturer' } }]]);
  });

  it('offline or an older server: today\'s behaviour (null, nothing sent)', async () => {
    await signIn(user());
    api.mockRejectedValue(new ApiError('network', 'offline'));
    expect(await onboardingAtStart(null)).toBeNull();
    api.mockReset().mockResolvedValue({ data: user() });
    expect(await onboardingAtStart('student')).toBeNull();
    expect(puts()).toHaveLength(0);
  });
});
