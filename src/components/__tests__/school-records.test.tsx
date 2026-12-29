/** Results and fees as teachers, a bursar, students and parents use them (backend docs/api/SCHOOL_RECORDS.md). */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import '@/__tests__/helpers/unhurried';
import FeesScreen from '@/app/admin/fees';
import StudentFeesScreen from '@/app/admin/fee/[student]';
import OverviewScreen from '@/app/institution/index';
import ChildScreen from '@/app/parent/[id]';
import MyResultsScreen from '@/app/profile/results';
import MarkClassScreen from '@/app/teach/results/[id]';
import { InstitutionProvider } from '@/context/institution-context';
import { ApiError, apiRequest } from '@/services/api-client';
import { money, readMoney, readScore, sessionNow, termNow, totalOf } from '@/services/records-api';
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
  type: 'school', institution_id: 'inst', institution_name: 'Hill College', institution_kind: 'secondary', role, status: 'active', label, title: null, unit, permissions, ...extra,
});
const BURSAR = school('bursar', 'Bursar', ['overview.view', 'students.view', 'classes.view', 'notices.view', 'fees.view', 'fees.manage']);
const T = termNow();
const SHEET = {
  class: { id: 'c1', name: 'JSS1 A', session: '2026/2027' }, term: T, components: [{ name: 'Tests', max: 40 }, { name: 'Exam', max: 60 }], grades: [{ grade: 'A', from: 70, word: 'Excellent' }, { grade: 'F', from: 0, word: '' }],
  published_at: null, subjects: [{ lecturer_course_id: 'm', code: 'MTH', title: 'Maths', can_edit: true }],
  students: [{ user_id: 'u1', name: 'Ama Obi', admission_number: '001', scores: { m: [30, null] } }, { user_id: 'u2', name: 'Ben Eze', admission_number: '002', scores: {} }],
  can: { publish: true, teacher_note: true, head_note: false },
};
const CARD = { id: 't', school: 'Hill College', class_name: 'JSS1 A', session: '2026/2027', term: 1, components: SHEET.components, average: 75, teacher_note: 'Works hard', head_note: null, subjects: [{ code: 'MTH', title: 'Maths', scores: [30, 45], total: 75, grade: 'A', word: 'Excellent', class_average: 61.2 }] };
const BILL = { name: 'Ama Obi', currency: 'NGN', how_to_pay: 'Pay at the office', left: 3_000_000, terms: [{ session: sessionNow(), term: 1, items: [{ name: 'Tuition', amount: 5_000_000 }], total: 5_000_000, paid: 2_000_000, left: 3_000_000 }], payments: [{ id: 'p', receipt_no: 7, session: sessionNow(), term: 1, kind: 'payment', amount: 2_000_000, method: 'cash', reference: null, paid_on: '2026-12-01', voided: false, void_reason: null }] };
const OWING = { currency: 'NGN', students: [{ user_id: 'u1', name: 'Ama Obi', admission_number: '001', class_name: 'JSS1 A', total: 5_000_000, paid: 0, left: 5_000_000 }, { user_id: 'u2', name: 'Ben Eze', admission_number: '002', class_name: 'JSS1 A', total: 5_000_000, paid: 5_000_000, left: 0 }], total: 10_000_000, paid: 5_000_000, owing: 1 };
const CHILD = { id: 'g1', name: 'Ama Obi', institution_id: 'inst', institution_name: 'Hill College', institution_kind: 'secondary', class_name: 'JSS1 A', school_records: true, relation: null, since: null, courses: [], due: [], week: { days_studied: 2, minutes: 40 }, notices: [] };

let answers: Record<string, unknown>;
beforeEach(() => {
  mockParams = {};
  mockSession.role = 'institution';
  jest.clearAllMocks();
  answers = {
    'GET /academic/me/access': { accounts: [BURSAR], children: 0 },
    'GET /academic/school/overview': { institution_id: 'inst', institution_name: 'Hill College', institution_kind: 'secondary', whole_school: true, quiet_after_days: 30, unplaced_courses: 0, totals: { students: 42, lecturers: 3, classes: 2, courses: 5, without_lecturer: 0, quiet: 0, open_reviews: 0, waiting_for_approval: 0 }, departments: [] },
    'GET /academic/school/fees/students': OWING,
    'GET /academic/school/fees/students/u1': BILL,
    [`GET /academic/school/classes/c1/results/${T}`]: SHEET,
    'GET /academic/results/mine': { results: [CARD] },
    'GET /academic/guardians/children/g1': CHILD,
    'GET /academic/guardians/children/g1/results': { results: [CARD] },
    'GET /academic/guardians/children/g1/fees': BILL,
  };
  api.mockImplementation(async (path: string, opts: { method?: string } = {}) => {
    const a = answers[`${opts.method ?? 'GET'} ${path}`];
    if (a === undefined) throw new ApiError('server', 'Not found', { status: 404 });
    return typeof a === 'function' ? a() : a;
  });
});
const inSchool = (el: React.ReactElement) => render(<InstitutionProvider>{el}</InstitutionProvider>);
const sent = (method: string, end: string) => api.mock.calls.filter(([p, o]) => p.endsWith(end) && o?.method === method).map(([, o]) => o.body);

it('reads scores and money exactly', () => {
  expect([readScore('35', 40), readScore('7,5', 40), readScore('', 40), readScore('41', 40), readScore('-1', 40)]).toEqual([35, 7.5, null, 'bad', 'bad']);
  expect([totalOf([30, 45.5]), totalOf([30, null]), totalOf([])]).toEqual([75.5, null, null]);
  expect([readMoney('50,000'), readMoney('0.29'), readMoney('0'), readMoney('1.234')]).toEqual([5_000_000, 29, null, null]);
  expect([money(5_000_000, 'NGN'), money(150_050, 'NGN'), money(-100, 'XYZ')]).toEqual(['₦50,000', '₦1,500.50', '-XYZ 1']);
  expect([sessionNow(new Date(2026, 8, 1)), sessionNow(new Date(2026, 7, 31))]).toEqual(['2026/2027', '2025/2026']);
});

it('a teacher enters scores: only changed students are sent, and too high is refused', async () => {
  answers[`PUT /academic/school/classes/c1/results/${T}/scores`] = { saved: 1 };
  mockParams = { id: 'c1', name: 'JSS1 A' };
  await render(<MarkClassScreen />);
  const exam = await screen.findByLabelText('Exam for Ama Obi');
  await fireEvent.changeText(exam, '61');
  await fireEvent.press(screen.getByText('Save 1 student'));
  expect(await screen.findByText('Check the scores for Ama Obi.')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Exam for Ama Obi'), '45');
  expect(screen.getByText('75 · A')).toBeTruthy();
  await fireEvent.press(screen.getByText('Save 1 student'));
  await waitFor(() => expect(sent('PUT', '/scores')).toEqual([{ lecturer_course_id: 'm', scores: { u1: [30, 45] } }]));
});

it('publishing with gaps names them first', async () => {
  answers[`POST /academic/school/classes/c1/results/${T}/publish`] = {};
  mockParams = { id: 'c1' };
  await render(<MarkClassScreen />);
  await fireEvent.press(await screen.findByText('Publish results'));
  expect(await screen.findByText(/Some scores aren’t in yet: Maths/)).toBeTruthy();
  expect(sent('POST', '/publish')).toEqual([]);
  await fireEvent.press(screen.getByText('Publish anyway'));
  await waitFor(() => expect(sent('POST', '/publish')).toEqual([{ anyway: true }]));
});

it('a bursar opens the school without asking for staff or courses, and finds who owes', async () => {
  await inSchool(<OverviewScreen />);
  expect(await screen.findByText('Fees')).toBeTruthy();
  expect(screen.queryByText('Reviews')).toBeNull();
  expect(api.mock.calls.some(([p]) => p === '/academic/school/lecturers' || p === '/academic/school/lecturer-courses')).toBe(false);
  await screen.unmount();
  await inSchool(<FeesScreen />);
  expect(await screen.findByText('Ben Eze')).toBeTruthy();
  await fireEvent.press(screen.getByText('Only those who owe'));
  await waitFor(() => expect(screen.queryByText('Ben Eze')).toBeNull());
  expect(screen.getByText('JSS1 A · ₦50,000 left')).toBeTruthy();
});

it('one payment form is one payment, even after a failed try', async () => {
  let tries = 0;
  answers['POST /academic/school/fees/students/u1/payments'] = () => {
    if (++tries === 1) throw new ApiError('server', 'Try again', { status: 500 });
    return {};
  };
  mockParams = { student: 'u1', term: '1' };
  await inSchool(<StudentFeesScreen />);
  await fireEvent.press(await screen.findByText('Record a payment'));
  await fireEvent.changeText(screen.getByLabelText('Amount'), '20,000');
  await fireEvent.press(screen.getByText('Record'));
  expect(await screen.findByText('Try again')).toBeTruthy();
  await fireEvent.press(screen.getByText('Record'));
  await waitFor(() => expect(tries).toBe(2));
  const [a, b] = sent('POST', '/payments');
  expect(a).toMatchObject({ amount: 2_000_000, term: 1, kind: 'payment', method: 'transfer', institution_id: 'inst' });
  expect(b.client_key).toBe(a.client_key);
});

it('a student and a parent read the report card; the parent also sees fees', async () => {
  await render(<MyResultsScreen />);
  // The average is a big number with its own label.
  expect(await screen.findByText('average')).toBeTruthy();
  expect(screen.getAllByText('75').length).toBeGreaterThan(0);
  expect(screen.getByLabelText('Maths: 75, A, Excellent')).toBeTruthy();
  await screen.unmount();
  mockParams = { id: 'g1' };
  await render(<ChildScreen />);
  expect(await screen.findByText('Works hard')).toBeTruthy();
  expect(await screen.findByText('Pay at the office')).toBeTruthy();
  expect(screen.getByText(/practice scores/)).toBeTruthy();
});

it('a university parent sees neither, and nothing is asked for', async () => {
  answers['GET /academic/guardians/children/g1'] = { ...CHILD, institution_kind: 'university', school_records: false };
  mockParams = { id: 'g1' };
  await render(<ChildScreen />);
  expect(await screen.findByText('Coming up')).toBeTruthy();
  expect(screen.queryByText('School fees')).toBeNull();
  expect(api.mock.calls.some(([p]) => /results|fees/.test(p))).toBe(false);
});
