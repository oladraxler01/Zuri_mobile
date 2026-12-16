const KEY = 'EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY';
process.env[KEY] = 'pk_test_x';

const mockOpen = jest.fn();
const mockReport = jest.fn();
const mockSignOut = jest.fn(() => Promise.resolve());
const mockSignIn: any = { create: jest.fn(), reload: jest.fn() };
const mockSignUp = { create: jest.fn() };
const mockClerk: any = {
  loaded: true,
  client: { signIn: mockSignIn, signUp: mockSignUp },
  load: jest.fn(),
  signOut: mockSignOut,
  setActive: jest.fn(),
};

jest.mock('@clerk/expo', () => ({ getClerkInstance: () => mockClerk }));
jest.mock('expo-web-browser', () => ({ openAuthSessionAsync: (...a: unknown[]) => mockOpen(...a) }));
jest.mock('@/services/monitoring', () => ({ reportError: (e: unknown) => mockReport(e) }));

/* eslint-disable-next-line @typescript-eslint/no-require-imports */
const { clerkToken } = require('@/services/clerk-auth') as typeof import('@/services/clerk-auth');

const BACK = 'leximobile://sso-callback?rotating_token_nonce=n%2B1';

beforeEach(() => {
  jest.clearAllMocks();
  mockClerk.session = null;
  mockSignIn.createdSessionId = null;
  mockSignIn.status = 'needs_identifier';
  mockSignIn.firstFactorVerification = {
    status: 'unverified',
    externalVerificationRedirectURL: new URL('https://accounts.google.com/x'),
  };
  mockSignIn.create.mockResolvedValue(undefined);
  mockSignIn.reload.mockResolvedValue(undefined);
  mockClerk.setActive.mockImplementation(async () => {
    mockClerk.session = { getToken: async () => 'clerk-jwt' };
  });
  mockOpen.mockResolvedValue({ type: 'success', url: BACK });
});

test('someone Clerk knows: returns the token and ends Clerk’s session', async () => {
  mockSignIn.reload.mockImplementation(async () => {
    mockSignIn.createdSessionId = 'sess_1';
  });
  await expect(clerkToken('google')).resolves.toBe('clerk-jwt');
  expect(mockSignIn.create).toHaveBeenCalledWith({ strategy: 'oauth_google', redirectUrl: 'leximobile://sso-callback' });
  expect(mockSignIn.reload).toHaveBeenCalledWith({ rotatingTokenNonce: 'n+1' });
  expect(mockClerk.setActive).toHaveBeenCalledWith({ session: 'sess_1' });
  expect(mockSignOut).toHaveBeenCalledTimes(1);
});

test('first time with this Apple account: creates the Clerk user', async () => {
  mockSignIn.firstFactorVerification.status = 'transferable';
  mockSignUp.create.mockResolvedValue({ createdSessionId: 'sess_2' });
  await expect(clerkToken('apple')).resolves.toBe('clerk-jwt');
  expect(mockSignUp.create).toHaveBeenCalledWith({ transfer: true });
  expect(mockClerk.setActive).toHaveBeenCalledWith({ session: 'sess_2' });
});

test('closing the page is not an error', async () => {
  mockOpen.mockResolvedValue({ type: 'dismiss' });
  await expect(clerkToken('google')).resolves.toBeNull();
  mockOpen.mockResolvedValue({ type: 'success', url: BACK });
  mockSignIn.firstFactorVerification.error = { code: 'oauth_access_denied' };
  await expect(clerkToken('google')).resolves.toBeNull();
  expect(mockReport).not.toHaveBeenCalled();
});

test('a failure shows a plain message and reports only the code', async () => {
  mockSignIn.create.mockRejectedValue({ errors: [{ code: 'strategy_not_allowed', message: 'ada@example.com' }] });
  await expect(clerkToken('apple')).rejects.toThrow('Apple sign-in isn’t available right now');
  expect(String(mockReport.mock.calls[0][0])).toContain('strategy_not_allowed');
  expect(String(mockReport.mock.calls[0][0])).not.toContain('ada@');
});
