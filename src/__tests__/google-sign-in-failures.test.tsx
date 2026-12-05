import { act, renderHook } from '@testing-library/react-native';
import { GOOGLE_TROUBLE_HINT, useSocialSignIn } from '@/hooks/use-social-sign-in';

const mockSignIn = jest.fn();
const mockReport = jest.fn();
const mockAfterSignIn = jest.fn();

jest.mock('@/hooks/use-after-sign-in', () => ({ useAfterSignIn: () => mockAfterSignIn }));
jest.mock('@/services/monitoring', () => ({ reportError: (e: unknown) => mockReport(e) }));
jest.mock('@/services/social-auth', () => {
  const actual = jest.requireActual('@/services/social-auth');
  return {
    ...actual,
    isGoogleSignInAvailable: () => true,
    isAppleSignInAvailable: () => Promise.resolve(false),
    socialSignIn: (...args: unknown[]) => mockSignIn(...args),
  };
});

beforeEach(() => {
  mockSignIn.mockReset();
  mockReport.mockReset();
  mockAfterSignIn.mockReset();
});

async function tapGoogle(hook: { current: ReturnType<typeof useSocialSignIn> }) {
  await act(async () => {
    await hook.current.signIn('google');
  });
}

test('one closed Google sheet stays silent', async () => {
  const onError = jest.fn();
  mockSignIn.mockResolvedValue({ status: 'cancelled' });
  const { result } = await renderHook(() => useSocialSignIn(onError));
  await tapGoogle(result);
  expect(onError).not.toHaveBeenCalledWith(GOOGLE_TROUBLE_HINT);
  expect(mockReport).not.toHaveBeenCalled();
});

test('two closes in a row point to email sign-in and report it quietly', async () => {
  const onError = jest.fn();
  mockSignIn.mockResolvedValue({ status: 'cancelled' });
  const { result } = await renderHook(() => useSocialSignIn(onError));
  await tapGoogle(result);
  await tapGoogle(result);
  expect(onError).toHaveBeenLastCalledWith(GOOGLE_TROUBLE_HINT);
  expect(mockReport).toHaveBeenCalledTimes(1);
  expect(String(mockReport.mock.calls[0][0])).toContain('closed twice in a row');
});

test('a failure shows the plain message the sign-in gave, never a code', async () => {
  const onError = jest.fn();
  const { GOOGLE_UNAVAILABLE } = jest.requireActual('@/services/social-auth');
  mockSignIn.mockRejectedValue(new Error(GOOGLE_UNAVAILABLE));
  const { result } = await renderHook(() => useSocialSignIn(onError));
  await tapGoogle(result);
  expect(onError).toHaveBeenLastCalledWith(GOOGLE_UNAVAILABLE);
  expect(onError.mock.calls.flat().join(' ')).not.toMatch(/SHA|DEVELOPER|code \d/);
});
