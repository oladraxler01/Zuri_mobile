/**
 * Simulated walk-throughs of the identity screens with a fake server:
 * sign-up on an existing email (BUG-02), role select (the school app for people
 * with a role only, #10; lecturer request), and where sign-in lands (#3).
 */
import React from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import SignUpScreen from '@/app/onboarding/sign-up';
import SignInScreen from '@/app/onboarding/sign-in';
import RoleSelectScreen from '@/app/onboarding/role-select';
import { register, login } from '@/services/auth-api';
import { listMemberships, requestLecturerRole } from '@/services/membership-api';
import { rememberRole } from '@/services/account-role';
import { ApiError } from '@/services/api-client';
import { FEATURES } from '@/constants/features';

// Every app open, as before the student-only launch. The lock has its own tests (student-only-launch.test.tsx).
beforeEach(() => {
  FEATURES.studentOnlyLaunch = false;
});

// ─── Fakes ────────────────────────────────────────────────────────

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
let mockParams: Record<string, string> = {};
// jest.mock factories run before this file's consts, so read the router lazily.
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => mockParams,
}));

const mockSession = { role: null as any, user: null as any, setRole: jest.fn(), completeOnboarding: jest.fn(), hydrated: true, signOut: jest.fn() };
jest.mock('@/context/session-context', () => ({
  useSession: () => mockSession,
  ROLE_HOME: { student: '/(tabs)', lecturer: '/lecturer', institution: '/institution' },
}));

let mockLecturerOnboarded = false;
jest.mock('@/context/lecturer-context', () => ({
  useLecturer: () => ({ profile: { onboarded: mockLecturerOnboarded } }),
}));
jest.mock('@/context/academic-context', () => ({ useAcademic: () => ({ setAcademicInfo: jest.fn() }) }));
jest.mock('@/hooks/use-zuri-fonts', () => ({ useZuriFonts: () => [true] }));
let mockGoogle = false;
jest.mock('@/hooks/use-social-sign-in', () => ({
  useSocialSignIn: () => ({ google: mockGoogle, apple: false, any: mockGoogle, busy: null, signIn: jest.fn() }),
}));
jest.mock('@/utils/account-owner', () => ({ startFreshForNewAccount: jest.fn(() => Promise.resolve()) }));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

jest.mock('@/services/membership-api', () => ({
  listMemberships: jest.fn(),
  requestLecturerRole: jest.fn(),
  serverInstitutionFor: (name: string) => (name === 'Veritas University' ? 'veritas_uni' : undefined),
}));
jest.mock('@/services/auth-api', () => ({
  ...jest.requireActual('@/services/auth-api'),
  register: jest.fn(),
  login: jest.fn(),
  setPendingSignIn: jest.fn(),
  resendVerification: jest.fn(),
}));


const mockRegister = register as jest.Mock;
const mockLogin = login as jest.Mock;
const mockList = listMemberships as jest.Mock;
const mockRequestLecturer = requestLecturerRole as jest.Mock;
const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});

const account = (role = 'student') => ({ id: 'u1', email: 'agada@x.com', role });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockParams = {};
  mockGoogle = false;
  mockSession.role = null;
  mockSession.user = null;
  mockLecturerOnboarded = false;
  mockList.mockResolvedValue([]);
});

// ─── BUG-02: sign-up on an email that already has an account ──────

describe('Sign up', () => {
  const fillForm = async (email: string) => {
    await fireEvent.changeText(screen.getByPlaceholderText('Full Name'), 'Agada B');
    await fireEvent.changeText(screen.getByPlaceholderText('Email Address'), email);
    await fireEvent.changeText(screen.getByPlaceholderText('Password'), 'longpassword1');
    await fireEvent.changeText(screen.getByPlaceholderText('Confirm Password'), 'longpassword1');
    await fireEvent.press(screen.getByLabelText('Continue'));
  };

  it('existing email in other capitals: says so and offers Sign in, never signs in', async () => {
    mockRegister.mockRejectedValue(new ApiError('server', 'email already registered', { status: 409 }));
    await render(<SignUpScreen />);
    await fillForm('  Agada@X.com ');

    await waitFor(() => expect(alertSpy).toHaveBeenCalled());
    expect(mockRegister).toHaveBeenCalledWith('agada@x.com', 'longpassword1');
    expect(mockLogin).not.toHaveBeenCalled();
    expect(mockRouter.push).not.toHaveBeenCalled();

    const [title, , buttons] = alertSpy.mock.calls[0] as any;
    expect(title).toBe('You already have an account');
    expect(screen.getByText(/An account with this email already exists/)).toBeTruthy();

    // Tapping "Sign in" opens sign-in with the email filled in.
    buttons.find((b: any) => b.text === 'Sign in').onPress();
    expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/onboarding/sign-in', params: { email: 'agada@x.com' } });
  });

  it('new email: goes on to the code screen', async () => {
    mockRegister.mockResolvedValue({ id: 'u2' });
    await render(<SignUpScreen />);
    await fillForm('new@x.com');
    await waitFor(() =>
      expect(mockRouter.push).toHaveBeenCalledWith({ pathname: '/onboarding/verify', params: { email: 'new@x.com', userId: 'u2' } })
    );
    expect(alertSpy).not.toHaveBeenCalled();
  });
});

// ─── 18 and over, wherever an account can be created ──────────────

describe('Age and terms', () => {
  const NOTE = /By creating an account you confirm you’re 18 or over and agree to the/;

  it('the create-account screen says so, and asks for no date of birth', async () => {
    await render(<SignUpScreen />);
    expect(screen.getByText(NOTE)).toBeTruthy();
    expect(screen.queryByPlaceholderText(/birth|age/i)).toBeNull();
  });

  it('the sign-in screen says so when Google or Apple could create an account', async () => {
    mockGoogle = true;
    await render(<SignInScreen />);
    expect(screen.getByLabelText('Continue with Google')).toBeTruthy();
    expect(screen.getByText(NOTE)).toBeTruthy();
  });
});

// ─── #10 and lecturer request: role select ────────────────────────

describe('Role select', () => {
  const SCHOOL = 'School leader or staff';
  const pickSchool = async () => {
    await render(<RoleSelectScreen />);
    await fireEvent.press(screen.getByLabelText(SCHOOL));
    await fireEvent.press(screen.getByLabelText('Get Started'));
  };

  it.each([
    ['a student account', []],
    ['a pending admin membership', [{ role: 'institution_admin', status: 'pending' }]],
  ])('%s does not open the school app; it says how to get a role', async (_who, memberships) => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    mockSession.user = account('student');
    mockList.mockResolvedValue(memberships);
    await pickSchool();
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Your school hasn’t added you yet', expect.any(String)));
    expect(mockSession.completeOnboarding).not.toHaveBeenCalled();
    expect(mockRouter.replace).not.toHaveBeenCalledWith('/institution');
  });

  it('a confirmed school admin goes straight in (no sign-in loop)', async () => {
    mockSession.user = account('student');
    mockList.mockResolvedValue([{ role: 'institution_admin', status: 'active' }]);
    await pickSchool();

    await waitFor(() => expect(mockSession.completeOnboarding).toHaveBeenCalledWith('institution')); // saved on the server
    expect(mockRouter.replace).toHaveBeenCalledWith('/institution');
    expect(mockRouter.push).not.toHaveBeenCalledWith('/onboarding/sign-in');
  });

  it('an account whose own role is institution_admin needs no check', async () => {
    mockSession.user = account('institution_admin');
    await pickSchool();
    await waitFor(() => expect(mockSession.completeOnboarding).toHaveBeenCalledWith('institution'));
    expect(mockList).not.toHaveBeenCalled();
  });

  const pickLecturer = async (universityName: string) => {
    mockSession.user = account('student');
    mockParams = { universityName, universityId: 'local-123' };
    await render(<RoleSelectScreen />);
    await fireEvent.press(screen.getByLabelText('Lecturer'));
    await fireEvent.press(screen.getByLabelText('Get Started'));
  };

  it('picking Lecturer sends a pending lecturer request to the school', async () => {
    mockRequestLecturer.mockResolvedValue({ role: 'lecturer', status: 'pending' });
    await pickLecturer('Veritas University');

    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/lecturer-setup'));
    expect(mockRequestLecturer).toHaveBeenCalledWith('veritas_uni');
    expect(mockSession.setRole).toHaveBeenCalledWith('lecturer');
    expect(alertSpy).not.toHaveBeenCalled();
  });

  it('a school not on Zuri gets no request (no junk memberships), just the preview', async () => {
    await pickLecturer('Some College');
    expect(mockRequestLecturer).not.toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/lecturer-setup');
  });

  it('already a student at that school: says so instead of pretending the request was sent', async () => {
    mockRequestLecturer.mockResolvedValue({ role: 'student', status: 'active' });
    await pickLecturer('Veritas University');

    await waitFor(() => expect(alertSpy).toHaveBeenCalled());
    expect(alertSpy.mock.calls[0][0]).toBe('Your school has you as a student');
    expect(mockRouter.push).not.toHaveBeenCalled();
  });

  it('request fails (offline): says so, and offers try again or the preview', async () => {
    mockRequestLecturer.mockRejectedValueOnce(new Error('You’re offline.')).mockResolvedValueOnce({ role: 'lecturer', status: 'pending' });
    await pickLecturer('Veritas University');

    await waitFor(() => expect(alertSpy).toHaveBeenCalled());
    const [title, , buttons] = alertSpy.mock.calls[0] as any;
    expect(title).toBe('Couldn’t send your request');
    expect(mockRouter.push).not.toHaveBeenCalled();

    await buttons.find((b: any) => b.text === 'Try again').onPress();
    await waitFor(() => expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/lecturer-setup'));
    expect(mockRequestLecturer).toHaveBeenCalledTimes(2);
  });
});

// ─── #3: where sign-in lands ──────────────────────────────────────

describe('Sign in', () => {
  const signIn = async (user: any, opts: { freshStart?: boolean } = {}) => {
    mockLogin.mockResolvedValue({ status: 'signed-in', user, freshStart: opts.freshStart ?? false });
    await render(<SignInScreen />);
    await fireEvent.changeText(screen.getByPlaceholderText('name@example.com'), 'agada@x.com');
    await fireEvent.changeText(screen.getByPlaceholderText('••••••••'), 'longpassword1');
    await fireEvent.press(screen.getByLabelText('Sign In'));

    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalled());
    return mockRouter.replace.mock.calls[0][0];
  };

  it('fills in the email passed from sign-up', async () => {
    mockParams = { email: 'agada@x.com' };
    await render(<SignInScreen />);
    expect(screen.getByDisplayValue('agada@x.com')).toBeTruthy();
  });

  it('a student signing back in goes home, not through university and role again', async () => {
    await rememberRole('u1', 'student');
    expect(await signIn(account('student'))).toBe('/(tabs)');
    expect(mockSession.setRole).toHaveBeenCalledWith('student');
  });

  it('a school admin lands on School Board', async () => {
    expect(await signIn(account('institution_admin'))).toBe('/institution');
  });

  it('School Board saved on the phone alone does not open School Board', async () => {
    await rememberRole('u1', 'institution');
    expect(await signIn(account('student'))).toBe('/onboarding/institution');
    expect(mockSession.setRole).not.toHaveBeenCalledWith('institution');
    expect(mockSession.completeOnboarding).not.toHaveBeenCalledWith('institution');
  });

  it('a lecturer (request still pending) who set up on this phone opens the lecturer app', async () => {
    mockList.mockResolvedValue([{ role: 'lecturer', status: 'pending' }]);
    mockLecturerOnboarded = true;
    expect(await signIn(account('student'))).toBe('/lecturer');
  });

  it('a lecturer on a new phone goes to lecturer setup', async () => {
    mockList.mockResolvedValue([{ role: 'lecturer', status: 'pending' }]);
    expect(await signIn(account('student'), { freshStart: true })).toBe('/onboarding/lecturer-setup');
  });

  it('a brand-new account with nothing on file is asked for university and role', async () => {
    expect(await signIn(account('student'))).toBe('/onboarding/institution');
  });
});
