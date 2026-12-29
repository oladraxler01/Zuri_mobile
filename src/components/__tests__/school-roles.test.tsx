/** School roles and parents as people use them (backend docs/api/SCHOOL_ROLES.md). */
import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import '@/__tests__/helpers/unhurried';
import { router } from 'expo-router';
import AccountsScreen from '@/app/accounts';
import SchoolPeopleScreen from '@/app/admin/people';
import ReviewsScreen from '@/app/admin/reviews';
import OverviewScreen from '@/app/institution/index';
import RoleSelectScreen from '@/app/onboarding/role-select';
import ChildScreen from '@/app/parent/[id]';
import LinkChildScreen from '@/app/parent/link';
import MyParentsScreen from '@/app/profile/parents';
import { InstitutionProvider } from '@/context/institution-context';
import { ApiError, apiRequest } from '@/services/api-client';
import { FEATURES } from '@/constants/features';

// Every app open, as before the student-only launch. The lock has its own tests (student-only-launch.test.tsx).
beforeEach(() => {
  FEATURES.studentOnlyLaunch = false;
});

jest.setTimeout(20_000);
const mockSession = { user: { id: 'u1', email: 'me@x.edu', role: 'student' }, role: 'institution' as string | null, setRole: jest.fn(), completeOnboarding: jest.fn(), signOut: jest.fn() };
let mockParams: Record<string, string> = {};

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));
jest.mock('react-native-reanimated', () => {
  const chain: Record<string, unknown> = {};
  for (const k of ['delay', 'duration', 'reduceMotion']) chain[k] = () => chain;
  return { __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeInDown: chain, ReduceMotion: { System: 'system' } };
});
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAwareScrollView: 'ScrollView' }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), dismissAll: jest.fn(), canGoBack: () => true },
  useRouter: () => jest.requireMock('expo-router').router,
  useLocalSearchParams: () => mockParams,
  Redirect: () => null,
}));
jest.mock('@/hooks/use-zuri-fonts', () => ({ useZuriFonts: () => [true] }));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn(), currentUser: () => ({ id: 'u1' }) }));
jest.mock('@/context/session-context', () => ({ ROLE_HOME: { student: '/(tabs)', lecturer: '/lecturer', institution: '/institution', parent: '/parent' }, useSession: () => mockSession }));
jest.mock('@/context/lecturer-context', () => ({ useLecturer: () => ({ profile: { onboarded: true } }) }));

const api = apiRequest as jest.Mock;
const school = (role: string, label: string, permissions: string[], unit: object | null = null, extra = {}) => ({
  type: 'school', institution_id: 'inst', institution_name: 'Hill University', institution_kind: 'university', role, status: 'active', label, title: null, unit, permissions, ...extra,
});
const VIEW = ['overview.view', 'students.view', 'staff.view', 'courses.view', 'notices.view', 'report.view', 'reviews.view'];
const HOD = school('department_admin', 'Head of department', [...VIEW, 'staff.approve', 'courses.manage', 'notices.send', 'reviews.raise', 'reviews.answer'], { type: 'department', id: 'cs', name: 'Computing' });
const QA = school('quality_assurance', 'Quality assurance', [...VIEW, 'audit.view', 'classes.view', 'reviews.raise']);
const LECTURER = { ...school('lecturer', '', []), type: 'lecturer', label: null };
const REVIEW = { id: 'r1', title: 'No quiz since May', detail: null, status: 'open', answer: null, department: { id: 'cs', name: 'Computing' }, course: null, raised_by: 'Ada', answered_by: null, created_at: '2026-12-01T09:00:00Z', can_answer: true, can_close: false };

/** Answers for each "METHOD /path"; anything else is a 404 from an older server. */
let answers: Record<string, unknown>;
beforeEach(() => {
  mockParams = {};
  mockSession.role = 'institution';
  jest.clearAllMocks();
  answers = {
    'GET /academic/me/access': { accounts: [HOD], children: 0 },
    'GET /academic/institutions/inst/hierarchy': { id: 'inst', name: 'Hill University', code: 'HU', faculties: [{ id: 'sci', name: 'Science', code: 'S', departments: [{ id: 'cs', faculty_id: 'sci', name: 'Computing', code: 'C', programs: [] }, { id: 'phy', faculty_id: 'sci', name: 'Physics', code: 'P', programs: [] }] }] },
    'GET /academic/school/lecturer-courses': { courses: [] },
    'GET /academic/school/lecturers': { lecturers: [] },
    'GET /academic/school/lecturer-requests': { requests: [{ user_id: 'n1', name: 'New' }] },
    'GET /academic/school/reviews': { reviews: [REVIEW] },
    'GET /academic/school/overview': {
      institution_id: 'inst', institution_name: 'Hill University', institution_kind: 'university', whole_school: false, quiet_after_days: 30, unplaced_courses: 0,
      totals: { students: 42, lecturers: 3, classes: 0, courses: 5, without_lecturer: 0, quiet: 2, open_reviews: 1, waiting_for_approval: 1 },
      departments: [{ id: 'cs', name: 'Computing', faculty_id: 'sci', faculty: 'Science', lecturers: 3, courses: 5, without_lecturer: 0, quiet: 2, open_reviews: 1 }],
    },
  };
  api.mockImplementation(async (path: string, opts: { method?: string } = {}) => {
    const a = answers[`${opts.method ?? 'GET'} ${path}`];
    if (a === undefined) throw new ApiError('server', 'Not found', { status: 404 });
    if (a instanceof Error) throw a;
    return a;
  });
});
const calls = (method: string) => api.mock.calls.filter(([, o]) => o?.method === method);
const inSchool = (ui: React.ReactElement) => render(<InstitutionProvider>{ui}</InstitutionProvider>);

describe('the school home', () => {
  it('shows a head of department their own part and what needs them', async () => {
    await inSchool(<OverviewScreen />);
    await waitFor(() => expect(screen.getByText('1 person wants to teach here')).toBeTruthy());
    expect(screen.getByText('Head of department · Computing')).toBeTruthy();
    expect(screen.getByLabelText('Students: 42')).toBeTruthy();
    expect(screen.getByText('Your departments')).toBeTruthy();
    expect(screen.queryByText('Roles')).toBeNull(); // not theirs to give
    expect(screen.queryByText('Activity log')).toBeNull();
  });

  it('never asks for what quality assurance may not see', async () => {
    answers['GET /academic/me/access'] = { accounts: [QA], children: 0 };
    await inSchool(<OverviewScreen />);
    await waitFor(() => expect(screen.getByText('Activity log')).toBeTruthy());
    expect(api.mock.calls.some(([p]) => p === '/academic/school/lecturer-requests')).toBe(false);
    expect(screen.queryByText(/wants to teach/)).toBeNull();
  });

  it('tells a dean with no faculty what to do', async () => {
    answers['GET /academic/me/access'] = { accounts: [{ ...HOD, unit: null, needs_unit: true }], children: 0 };
    await inSchool(<OverviewScreen />);
    await waitFor(() => expect(screen.getByText('Your department isn’t set yet')).toBeTruthy());
  });

  it('still works with a server from before roles', async () => {
    delete answers['GET /academic/me/access'];
    delete answers['GET /academic/school/overview'];
    answers['GET /users/me/memberships'] = { data: [{ institution_id: 'inst', role: 'institution_admin', status: 'active' }] };
    await inSchool(<OverviewScreen />);
    await waitFor(() => expect(screen.getByText('Activity log')).toBeTruthy());
    expect(screen.queryByText('Reviews')).toBeNull();
  });
});

describe('roles', () => {
  it('gives a role with its department, and removes only what the school gave', async () => {
    answers['GET /academic/me/access'] = { accounts: [school('institution_admin', 'Administrator', [...VIEW, 'people.appoint', 'school.manage'])], children: 0 };
    answers['GET /academic/school/people'] = {
      people: [
        { id: 'membership:u1', user_id: 'u1', name: 'Me', email: 'me@x.edu', role: 'institution_admin', label: 'Administrator', title: null, unit: null, source: 'zuri' },
        { id: 'a1', user_id: 'u2', name: 'Ben', email: 'ben@x.edu', role: 'quality_assurance', label: 'Quality assurance', title: null, unit: null, source: 'school' },
      ],
      roles: [{ role: 'school_head', label: 'Vice-Chancellor', unit: null }, { role: 'department_admin', label: 'Head of department', unit: 'department' }],
    };
    answers['POST /academic/school/people'] = {};
    answers['DELETE /academic/school/people/a1'] = null;
    await inSchool(<SchoolPeopleScreen />);
    await waitFor(() => expect(screen.getByText('Give someone a role')).toBeTruthy());
    expect(screen.getAllByText('Remove')).toHaveLength(1);

    await fireEvent.press(screen.getByText('Give someone a role'));
    await fireEvent.changeText(screen.getByLabelText('Their email'), ' ada@x.edu ');
    await fireEvent.press(screen.getByLabelText('Head of department'));
    await fireEvent.press(screen.getByText('Give role')); // no department yet
    expect(calls('POST')).toHaveLength(0);
    await fireEvent.press(screen.getByLabelText('Computing'));
    await fireEvent.press(screen.getByText('Give role'));
    await waitFor(() => expect(calls('POST')).toHaveLength(1));
    expect(calls('POST')[0][1].body).toEqual({ email: 'ada@x.edu', role: 'department_admin', invite: true, unit_id: 'cs', institution_id: 'inst' });
  });
});

describe('reviews', () => {
  it('a head of department answers one, and can only ask about their own department', async () => {
    answers['POST /academic/school/reviews/r1/answer'] = { ...REVIEW, status: 'answered', answer: 'Friday', answered_by: 'Me' };
    await inSchool(<ReviewsScreen />);
    await waitFor(() => expect(screen.getByText('No quiz since May')).toBeTruthy());
    await fireEvent.press(screen.getByText('Answer'));
    await fireEvent.changeText(screen.getByLabelText('Your answer'), 'Friday');
    await fireEvent.press(screen.getByText('Send answer'));
    await waitFor(() => expect(screen.getByText('Me answered')).toBeTruthy());

    await fireEvent.press(screen.getByText('Ask for a review'));
    expect(screen.getByLabelText('Computing')).toBeTruthy();
    expect(screen.queryByLabelText('Physics')).toBeNull();
    expect(screen.queryByLabelText('Whole school')).toBeNull();
  });
});

describe('switching account', () => {
  it('a head of department who teaches can go to the lecturer app', async () => {
    answers['GET /academic/me/access'] = { accounts: [LECTURER, HOD, QA], children: 1 };
    await inSchool(<AccountsScreen />);
    await waitFor(() => expect(screen.getByText('Head of department · Computing, Quality assurance')).toBeTruthy());
    expect(screen.getByText('1 student')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Lecturer, Hill University'));
    expect(mockSession.setRole).toHaveBeenCalledWith('lecturer');
    expect(router.replace).toHaveBeenCalledWith('/lecturer');
  });
});

describe('choosing how to use Zuri', () => {
  it('nobody makes themselves a dean', async () => {
    mockSession.role = null;
    answers['GET /academic/me/access'] = { accounts: [], children: 0 };
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<RoleSelectScreen />);
    await fireEvent.press(screen.getByLabelText('School leader or staff'));
    await fireEvent.press(screen.getByLabelText('Get Started'));
    await waitFor(() => expect(alert).toHaveBeenCalledWith('Your school hasn’t added you yet', expect.stringContaining('me@x.edu')));
    expect(mockSession.completeOnboarding).not.toHaveBeenCalled();
  });

  it('someone the school added goes straight in', async () => {
    mockSession.role = null;
    await render(<RoleSelectScreen />);
    await fireEvent.press(screen.getByLabelText('School leader or staff'));
    await fireEvent.press(screen.getByLabelText('Get Started'));
    await waitFor(() => expect(mockSession.completeOnboarding).toHaveBeenCalledWith('institution'));
  });
});

describe('parents', () => {
  it('links with a code and becomes a parent', async () => {
    mockSession.role = null;
    answers['POST /academic/guardians/link'] = { id: 'g1', name: 'Tolu' };
    await render(<LinkChildScreen />);
    await fireEvent.changeText(screen.getByLabelText('Parent code'), 'ABCDE-FGHJ');
    await fireEvent.press(screen.getByText('Link'));
    expect(calls('POST')).toHaveLength(0); // one short
    await fireEvent.changeText(screen.getByLabelText('Parent code'), 'ABCDE-FGHJK');
    await fireEvent.press(screen.getByLabelText('Mother'));
    await fireEvent.press(screen.getByText('Link'));
    await waitFor(() => expect(mockSession.completeOnboarding).toHaveBeenCalledWith('parent'));
    expect(calls('POST')[0][1].body).toEqual({ code: 'ABCDE-FGHJK', relation: 'Mother' });
  });

  it('a wrong code says so and changes nothing', async () => {
    answers['POST /academic/guardians/link'] = new ApiError('server', 'That code isn’t right.', { status: 404 });
    await render(<LinkChildScreen />);
    await fireEvent.changeText(screen.getByLabelText('Parent code'), 'ABCDEFGHJK');
    await fireEvent.press(screen.getByText('Link'));
    await waitFor(() => expect(screen.getByText('That code isn’t right.')).toBeTruthy());
    expect(mockSession.setRole).not.toHaveBeenCalled();
  });

  it('sees the week, what is due and the teachers', async () => {
    mockParams = { id: 'g1' };
    answers['GET /academic/guardians/children/g1'] = {
      id: 'g1', name: 'Tolu Ade', institution_id: 'inst', institution_name: 'Hill University', institution_kind: 'university', class_name: null, relation: 'Mother', since: null,
      courses: [{ code: 'CSC 301', title: 'Data Structures', teachers: ['Dr Obi'] }], due: [{ title: 'Test 1', kind: 'test', course_code: 'CSC 301', due_at: '2027-01-05T09:00:00Z' }],
      week: { days_studied: 4, minutes: 95 }, notices: [],
    };
    await render(<ChildScreen />);
    await waitFor(() => expect(screen.getByLabelText('This week: 4/7, days studied · 1 h 35 min')).toBeTruthy());
    expect(screen.getByText('Dr Obi')).toBeTruthy();
    expect(screen.getByText(/^CSC 301 · test · .*5/)).toBeTruthy(); // the day, not "Today"
  });

  it('a university student makes a code and removes someone', async () => {
    answers['GET /academic/guardians/mine'] = { guardians: [{ id: 'g1', name: 'Mum', relation: 'Mother', since: null, can_remove: true }, { id: 'g2', name: 'Dad', relation: null, since: null, can_remove: false }] };
    answers['POST /academic/guardians/codes'] = { code: 'ABCDE-FGHJK', expires_at: '2027-01-05T09:00:00Z' };
    await render(<MyParentsScreen />);
    await waitFor(() => expect(screen.getByText('Mum')).toBeTruthy());
    expect(screen.getByLabelText('Remove Mum')).toBeTruthy();
    expect(screen.queryByLabelText('Remove Dad')).toBeNull();
    await fireEvent.press(screen.getByText('Make a code'));
    await waitFor(() => expect(screen.getByText('ABCDE-FGHJK')).toBeTruthy());
    expect(calls('POST')[0][1].body).toEqual({});
  });
});
