/** FEATURES.studentOnlyLaunch: only students can use Zuri; every other app is closed, not deleted. */
import React from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import AccountsScreen from '@/app/accounts';
import AdminLayout from '@/app/admin/_layout';
import InstitutionLayout from '@/app/institution/_layout';
import LecturerLayout from '@/app/lecturer/_layout';
import InstitutionSelectScreen from '@/app/onboarding/institution';
import LecturerSetupScreen from '@/app/onboarding/lecturer-setup';
import OpeningScreen from '@/app/onboarding/opening';
import RoleSelectScreen from '@/app/onboarding/role-select';
import ParentLayout from '@/app/parent/_layout';
import TeachLayout from '@/app/teach/_layout';
import { ReminderSync } from '@/components/reminder-sync';
import { StudentOnlyScreen, useStudentOnlyCheck } from '@/components/student-only';
import { FEATURES } from '@/constants/features';
import { useAfterSignIn } from '@/hooks/use-after-sign-in';
import { destinationAfterSignIn, isLockedRole, rememberRole, studentFirstRole } from '@/services/account-role';
import { ApiError, apiRequest, saveSession, type AuthUser } from '@/services/api-client';
import { flushOnboarding, healOnboarding, onboardingAtStart, pendingKey } from '@/services/onboarding-sync';

const SHIPPED = FEATURES.studentOnlyLaunch;
const mockSession = { user: null as any, role: null as string | null, hydrated: true, setRole: jest.fn(), completeOnboarding: jest.fn(), signOut: jest.fn() };
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
let mockOnline = true;

jest.mock('expo-router', () => {
  const { Text: T } = jest.requireActual('react-native');
  const Nav = () => <T>navigator</T>;
  return {
    get router() {
      return mockRouter;
    },
    useRouter: () => mockRouter,
    useLocalSearchParams: () => ({}),
    Redirect: ({ href }: { href: string }) => <T>{`go:${href}`}</T>,
    Stack: Nav,
    Tabs: Object.assign(Nav, { Screen: () => null }),
  };
});
jest.mock('@/context/session-context', () => ({ ROLE_HOME: { student: '/(tabs)' }, useSession: () => mockSession }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('@/context/lecturer-context', () => ({ useLecturer: () => ({ profile: { onboarded: false } }) }));
const mockAcademic = { state: { preferences: {}, timetable: [], courses: [] }, hydrated: false, setAcademicInfo: jest.fn() };
jest.mock('@/context/academic-context', () => ({ useAcademic: () => mockAcademic }));
jest.mock('@/context/planner-context', () => ({ usePlanner: () => ({ assessments: [], hydrated: false }) }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ lectures: [], loaded: false }) }));
jest.mock('@/context/progress-context', () => ({ useProgress: () => ({ events: [], loaded: false }) }));
jest.mock('@/context/institution-context', () => ({ useInstitution: () => ({}) }));
jest.mock('@/services/companion', () => ({ loadCompanion: jest.fn(), useCompanion: () => null }));
jest.mock('@/services/notifications', () => ({ getNotificationPermission: jest.fn(async () => 'granted'), onNotificationsAllowed: () => () => {}, notificationsSupported: true }));
jest.mock('@/services/feature-flags', () => ({ useFlag: () => false }));
jest.mock('expo-notifications', () => ({ addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })) }));
jest.mock('@/components/preview-banner', () => ({ PreviewBanner: () => null }));
jest.mock('@/components/zuri-bottom-tab-bar', () => ({ ZuriBottomTabBar: () => null }));
const mockTutorial = jest.fn();
jest.mock('@/components/tutorial/tutorial-store', () => ({ requestTutorial: (id: string) => mockTutorial(id) }));
jest.mock('@/components/tutorial/tutorial', () => ({ Tutorial: () => null, TutorialWhenDue: () => null }));
jest.mock('@/components/bento', () => ({}));
jest.mock('@/components/guardian-code', () => ({}));
jest.mock('@/hooks/use-zuri-fonts', () => ({ useZuriFonts: () => [true] }));
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn() }));

const api = apiRequest as jest.Mock;
const user = (over: Partial<AuthUser> = {}): AuthUser => ({ id: 'u1', email: 'a@b.c', role: 'student', ...over });
const m = (role: string, status = 'active') => ({ role, status, institution_id: 'i1' });
const account = (type: string) => ({ type, institution_id: 'i1', institution_kind: 'university', role: type, status: 'active', permissions: [] });
/** What the server says about the account. `null` access: a server from before it had the list. */
const server = (memberships: object[], access: object | null = null) =>
  api.mockImplementation(async (path: string) => {
    if (path === '/users/me/memberships') return { data: memberships };
    if (path === '/academic/me/access' && access) return access;
    throw new ApiError('server', 'Not found', { status: 404 });
  });
const writes = () => api.mock.calls.filter(([, o]) => o?.method && o.method !== 'GET');
const signIn = (u: AuthUser) => saveSession({ access_token: 'a', refresh_token: 'r', expires_at: new Date(Date.now() + 3600_000).toISOString(), user: u });

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  FEATURES.studentOnlyLaunch = true;
  mockOnline = true;
  mockSession.user = null;
  mockSession.role = null;
  server([]);
});

it('is on for launch', () => {
  expect(SHIPPED).toBe(true);
});

it('locks every role but student, and none when it is off', () => {
  expect((['lecturer', 'institution', 'parent'] as const).map(isLockedRole)).toEqual([true, true, true]);
  expect([isLockedRole('student'), isLockedRole(null)]).toEqual([false, false]);
  FEATURES.studentOnlyLaunch = false;
  expect(isLockedRole('lecturer')).toBe(false);
});

describe('routes', () => {
  const LAYOUTS: [string, React.ComponentType, string][] = [
    ['lecturer', LecturerLayout, 'lecturer'],
    ['teach', TeachLayout, 'lecturer'],
    ['admin', AdminLayout, 'institution'],
    ['institution', InstitutionLayout, 'institution'],
    ['parent', ParentLayout, 'parent'],
  ];
  it.each(LAYOUTS)('/%s is closed to everyone, and opens again with the switch off', async (_n, Layout, own) => {
    for (const role of [null, 'student', own]) {
      mockSession.role = role;
      const view = await render(<Layout />);
      expect(screen.getByText('go:/')).toBeTruthy();
      expect(screen.queryByText('navigator')).toBeNull();
      await view.unmount();
    }
    FEATURES.studentOnlyLaunch = false;
    await render(<Layout />);
    expect(screen.getByText('navigator')).toBeTruthy();
  });

  it.each([
    ['lecturer set-up', LecturerSetupScreen],
    ['switch account', AccountsScreen],
  ])('%s goes home', async (_n, Screen) => {
    mockSession.role = 'student';
    await render(<Screen />);
    expect(screen.getByText('go:/')).toBeTruthy();
  });

  it.each([{ type: 'school_review' }, { type: 'school_role' }, { type: 'guardian_linked' }, { type: 'fee_payment' }])('a tap on $type opens nothing', async (data) => {
    mockSession.role = 'student';
    await render(<ReminderSync />);
    const tap = (Notifications.addNotificationResponseReceivedListener as jest.Mock).mock.calls[0][0];
    const response = (d: object) => ({ notification: { request: { content: { data: d } } } });
    tap(response(data));
    expect(mockRouter.push).not.toHaveBeenCalled();
    tap(response({ type: 'results_published' }));
    expect(mockRouter.push).toHaveBeenCalledWith('/profile/results');
  });
});

describe('onboarding', () => {
  it('asks for the role again with the switch off', async () => {
    FEATURES.studentOnlyLaunch = false;
    await render(<InstitutionSelectScreen />);
    await fireEvent.press(screen.getByLabelText(/^Veritas University/));
    expect(mockSession.setRole).not.toHaveBeenCalled();
    expect(mockRouter.push).toHaveBeenCalledWith(expect.objectContaining({ pathname: '/onboarding/role-select' }));
  });

  it('never shows the role screen', async () => {
    const view = await render(<RoleSelectScreen />);
    expect(screen.getByText('go:/')).toBeTruthy();
    await view.unmount();
    mockSession.user = user();
    await render(<RoleSelectScreen />);
    expect(screen.getByText('go:/')).toBeTruthy();
    expect(screen.queryByText('How will you use Zuri?')).toBeNull();
  });
});

describe('which app an account opens', () => {
  it('student whenever anything says so', () => {
    expect(studentFirstRole(user(), [m('lecturer'), m('student')], null, 'lecturer')).toBe('student');
    expect(studentFirstRole(user(), [], { accounts: [account('school'), account('student')], children: 1 } as any, null)).toBe('student');
    expect(studentFirstRole(user({ onboarding_role: 'student' }), [m('lecturer', 'pending')], null, null)).toBe('student');
  });

  it('their own role otherwise, and nothing for a new account', () => {
    expect(studentFirstRole(user(), [m('lecturer', 'pending')], null, null)).toBe('lecturer');
    expect(studentFirstRole(user({ role: 'institution_admin' }), [], null, null)).toBe('institution');
    expect(studentFirstRole(user(), [], { accounts: [], children: 2 }, null)).toBe('parent');
    expect(studentFirstRole(user({ onboarding_role: 'lecturer' }), [], null, null)).toBe('lecturer');
    // A suspended student membership, or the account's default role, isn't enough.
    expect(studentFirstRole(user(), [m('student', 'suspended')], null, null)).toBeNull();
    expect(studentFirstRole(user(), [], null, null)).toBeNull();
  });

  const go = (u: AuthUser, freshStart = false) => destinationAfterSignIn(u, { freshStart, lecturerSetUp: false });
  it('sign-in: a new account and a returning student to the app, a lecturer to the locked page', async () => {
    expect(await go(user())).toEqual({ role: 'student', href: '/(tabs)', isNew: true });
    expect(await go(user({ onboarded_at: '2026-12-01', onboarding_role: 'student' }), true)).toEqual({ role: 'student', href: '/(tabs)' });
    server([m('lecturer')]);
    expect(await go(user(), true)).toEqual({ role: 'lecturer', href: '/' });
  });

  it('sign-in: someone who teaches and studies opens the student app', async () => {
    server([m('lecturer'), m('student')], { accounts: [account('lecturer'), account('student')], children: 0 });
    await rememberRole('u1', 'lecturer');
    expect(await go(user())).toEqual({ role: 'student', href: '/(tabs)' });
  });

  it('a first Google sign-in by someone their school already added is locked, not made a student', async () => {
    server([], { accounts: [account('school')], children: 0 });
    let after!: ReturnType<typeof useAfterSignIn>;
    const Probe = () => {
      after = useAfterSignIn();
      return null;
    };
    await render(<Probe />);
    await signIn(user({ onboarded_at: null }));
    await act(() => after(user({ onboarded_at: null }), { freshStart: false, isNewUser: true }));
    expect(mockSession.setRole).toHaveBeenCalledWith('institution');
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
    expect(writes()).toEqual([]);
  });
});

describe('a new student goes straight in', () => {
  const after = async (u: AuthUser) => {
    let hook!: ReturnType<typeof useAfterSignIn>;
    const Probe = () => {
      hook = useAfterSignIn();
      return null;
    };
    await render(<Probe />);
    let opened: boolean | undefined;
    await act(async () => {
      opened = await hook(u, { freshStart: true });
    });
    return opened;
  };

  it('to Home, set up on the server, and no tutorial opens by itself', async () => {
    expect(await after(user({ onboarded_at: null }))).toBe(true);
    expect(mockSession.completeOnboarding).toHaveBeenCalledWith('student');
    expect(mockTutorial).not.toHaveBeenCalled(); // the guide on Home does this now
    expect(mockRouter.replace.mock.calls).toEqual([['/(tabs)']]);
  });

  it('but never on a guess: with no answer from the server nobody is made a student', async () => {
    api.mockRejectedValue(new ApiError('network', 'Offline'));
    expect(await after(user({ onboarded_at: null }))).toBe(false);
    expect(mockSession.completeOnboarding).not.toHaveBeenCalled();
    expect(mockTutorial).not.toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith('/onboarding/opening');
  });

  it('a returning student doesn’t get the tutorial again', async () => {
    expect(await after(user({ onboarded_at: '2026-12-01', onboarding_role: 'student' }))).toBe(true);
    expect(mockTutorial).not.toHaveBeenCalled();
    expect(mockSession.completeOnboarding).not.toHaveBeenCalled();
  });

  it('someone who closed the app part-way is let in, or can try again', async () => {
    mockSession.user = user({ onboarded_at: null });
    api.mockRejectedValue(new ApiError('network', 'Offline'));
    await render(<OpeningScreen />);
    expect(await screen.findByText('Couldn’t reach Zuri')).toBeTruthy();
    server([]);
    await fireEvent.press(screen.getByText('Try again'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenLastCalledWith('/(tabs)'));
  });
});

describe('the server is never told a locked role', () => {
  it('neither healed nor sent from an earlier save, which is kept', async () => {
    const u = user({ onboarded_at: null });
    await signIn(u);
    await healOnboarding(u, 'lecturer');
    await AsyncStorage.setItem(pendingKey('u1'), 'lecturer');
    await flushOnboarding();
    expect(writes()).toEqual([]);
    expect(await AsyncStorage.getItem(pendingKey('u1'))).toBe('lecturer');
    FEATURES.studentOnlyLaunch = false;
    await flushOnboarding();
    expect(writes()).toHaveLength(1);
  });

  it('app start: a lecturer who never finished set-up is locked; a new student carries on', async () => {
    await signIn(user({ onboarded_at: null }));
    expect(await onboardingAtStart(null)).toBeNull();
    server([m('lecturer', 'pending')]);
    expect(await onboardingAtStart(null)).toBe('lecturer');
    expect(writes()).toEqual([]);
  });
});

describe('a saved lecturer session', () => {
  function Shell() {
    const state = useStudentOnlyCheck();
    return state === 'open' ? <Text>app</Text> : <StudentOnlyScreen checking={state === 'checking'} />;
  }
  beforeEach(() => {
    mockSession.role = 'lecturer';
    mockSession.user = user();
  });

  it('sees one page, keeps its role, and can sign out', async () => {
    server([m('lecturer')]);
    await render(<Shell />);
    expect(await screen.findByText('Zuri is for students right now')).toBeTruthy();
    expect(mockSession.setRole).not.toHaveBeenCalled();
    expect(writes()).toEqual([]);
    await fireEvent.press(screen.getByText('Sign out'));
    expect(mockSession.signOut).toHaveBeenCalled();
    expect(mockRouter.replace).toHaveBeenCalledWith('/onboarding/welcome');
  });

  it('goes to the student app when they are also a student', async () => {
    server([m('lecturer'), m('student')]);
    await render(<Shell />);
    await waitFor(() => expect(mockSession.setRole).toHaveBeenCalledWith('student'));
    expect(writes()).toEqual([]);
  });

  it('offline: the page, straight away', async () => {
    mockOnline = false;
    await render(<Shell />);
    expect(screen.getByText('Zuri is for students right now')).toBeTruthy();
  });

  it('students and signed-out people see the app; so does everyone with the switch off', async () => {
    for (const role of ['student', null]) {
      mockSession.role = role;
      const view = await render(<Shell />);
      expect(screen.getByText('app')).toBeTruthy();
      await view.unmount();
    }
    mockSession.role = 'lecturer';
    FEATURES.studentOnlyLaunch = false;
    await render(<Shell />);
    expect(screen.getByText('app')).toBeTruthy();
  });
});
