/**
 * Every teacher and school screen, drawn for each kind of school. A secondary
 * school must never see a university word; a university must see its own.
 */
import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { SchoolWordsContext } from '@/context/school-words-context';
import { schoolWords, type SchoolKind } from '@/utils/school-words';
import type { Lecture } from '@/types/lecture';
import { FEATURES } from '@/constants/features';

// Every app open, as before the student-only launch. The lock has its own tests (student-only-launch.test.tsx).
beforeEach(() => {
  FEATURES.studentOnlyLaunch = false;
});

let mockParams: Record<string, string> = {};
let mockEmpty = false;
let mockRole = 'lecturer';
let mockMyRole = 'lecturer';
let mockSchool: Record<string, unknown> = {};
let mockTeaching: Record<string, unknown> = {};
let mockLectures: unknown[] = [];

jest.mock('expo-router', () => {
  const { Text, View } = require('react-native');
  const { useEffect } = require('react');
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true };
  const navigation = { addListener: () => () => {}, dispatch: jest.fn() };
  const Tabs = ({ children, tabBar }: any) => (
    <View>
      {children}
      {tabBar({ state: { index: 0, routes: [] }, descriptors: {}, emitter: {}, navigateToTab: jest.fn() })}
    </View>
  );
  Tabs.Screen = function Screen({ options }: any) {
    return <Text>{options.title}</Text>;
  };
  return {
    router,
    useRouter: () => router,
    useNavigation: () => navigation,
    usePreventRemove: () => {},
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (fn: () => void) => useEffect(fn, [fn]),
    Tabs,
    Redirect: () => null,
  };
});
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), File: jest.fn(), Paths: {} }));
jest.mock('expo-keep-awake', () => ({ activateKeepAwakeAsync: () => Promise.resolve(), deactivateKeepAwake: jest.fn() }));
jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  useAudioPlayer: () => ({ pause: jest.fn(), play: jest.fn(), seekTo: jest.fn(), replace: jest.fn() }),
  useAudioPlayerStatus: () => ({ currentTime: 0, playing: false }),
  useAudioRecorder: () => ({ stop: jest.fn(), isRecording: false }),
  useAudioRecorderState: () => ({ durationMillis: 0, metering: -60 }),
  getRecordingPermissionsAsync: () => Promise.resolve({ granted: true }),
  requestRecordingPermissionsAsync: () => Promise.resolve({ granted: true }),
  setAudioModeAsync: () => Promise.resolve(),
}));
jest.mock('react-native-reanimated', () => {
  const { View, Text, ScrollView } = require('react-native');
  const same = (v: unknown) => v;
  // Entry animations are chained: FadeInDown.delay(40).duration(200)
  const entry: any = new Proxy({}, { get: () => () => entry });
  return {
    __esModule: true,
    FadeIn: entry, FadeInDown: entry, FadeInUp: entry, FadeOut: entry, ReduceMotion: { System: 'system' }, useReducedMotion: () => false,
    default: { View, Text, ScrollView, createAnimatedComponent: same },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withRepeat: same, withTiming: same, withSpring: same, withDelay: (_: number, v: unknown) => v,
    cancelAnimation: jest.fn(), runOnJS: same,
    Easing: { linear: 0, quad: 0, cubic: 0, inOut: same, out: same, in: same },
  };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/hooks/use-zuri-fonts', () => ({ useZuriFonts: () => [true] }));
// Contexts hand back the same objects on every render, as the real ones do;
// fresh ones would restart each screen's effects for ever.
jest.mock('@/hooks/use-live-transcript', () => {
  const live = { segments: [], audioParts: [], audioUris: [], interim: '', warning: '', missedSeconds: 0, level: 0, start: jest.fn(), stop: jest.fn() };
  return { liveTranscriptionAvailable: () => false, useLiveTranscript: () => live };
});
jest.mock('@/hooks/use-class-signals', () => {
  const none = {};
  return { useClassSignals: () => none };
});
jest.mock('@/hooks/use-recording-sync', () => {
  const sync = { state: null, fraction: 0 };
  return { useRecordingSync: () => sync };
});
jest.mock('@/components/recording-sync', () => ({ RecordingSyncRow: () => null }));
jest.mock('@/components/report-answer', () => ({ ReportAnswer: () => null }));
jest.mock('@/context/network-context', () => {
  const network = { isOnline: true, isMetered: false };
  return { useNetwork: () => network };
});
jest.mock('@/context/session-context', () => {
  const session = { user: { id: 'me', role: 'institution_admin' }, role: '', signOut: jest.fn(), setRole: jest.fn(), completeOnboarding: jest.fn() };
  return { useSession: () => Object.assign(session, { role: mockRole }), ROLE_HOME: {} };
});
jest.mock('@/context/institution-context', () => ({ useInstitution: () => mockSchool }));
jest.mock('@/context/lecturer-context', () => ({ useLecturer: () => mockTeaching }));
jest.mock('@/context/lectures-context', () => {
  const value = {
    lectures: [] as unknown[], loaded: true, getLecture: () => mockLectures[0],
    updateLecture: jest.fn(), retryProcessing: jest.fn(), deleteLecture: jest.fn(), saveRecording: jest.fn(),
  };
  return { useLectures: () => Object.assign(value, { lectures: mockLectures }) };
});
jest.mock('@/context/materials-context', () => {
  const value = { materials: [], addMaterial: jest.fn() };
  return { useMaterials: () => value };
});
jest.mock('@/context/progress-context', () => {
  const value = { log: jest.fn() };
  return { useProgress: () => value };
});
jest.mock('@/context/academic-context', () => {
  const value = { state: { courses: [], timetable: [], preferences: {} } };
  return { useAcademic: () => value };
});
jest.mock('@/utils/pick-material', () => ({ pickAndUploadMaterial: jest.fn() }));
jest.mock('@/components/sharing/share-queue-sync', () => {
  const none: unknown[] = [];
  return { useShareQueue: () => none };
});
jest.mock('@/services/api-client', () => ({
  ...jest.requireActual('@/services/api-client'),
  currentUser: () => ({ id: 'me' }),
  apiRequest: jest.fn(async (path: string) => {
    const group = { id: 'g1', code: 'MTH SS2', title: 'Algebra', lecturer_name: 'Ada Obi', members: 3, my_role: mockMyRole, my_status: 'active' };
    if (path === '/users/me') return { data: {} };
    if (path === '/users/me/memberships') return { data: [{ role: 'institution_admin', status: 'active', institution_id: 's1' }] };
    if (path === '/ai/analytics/costs')
      return { institution_id: 'ALL', total_requests: 1, total_tokens: 1, total_cost_usd: 1, cache_hits: 0, cache_hit_rate: 0, estimated_avoided_tokens: 0 };
    if (path.startsWith('/academic/companion/school-report'))
      return { from: '2026-12-01', to: '2026-12-08', days: 7, activity: null, classes: [], topics: [], insights: [], note: '' };
    if (path === '/academic/me/access') return { accounts: [], children: 0 };
    if (path === '/academic/school/people')
      return {
        people: [],
        roles: ['school_head', 'faculty_admin', 'department_admin', 'registry_officer'].map((role) => ({ role, label: role, unit: role === 'faculty_admin' ? 'faculty' : null })),
      };
    if (mockEmpty) return { students: [], entries: [], notices: [], items: [], groups: [], courses: [], contacts: [], signals: [] };
    return {
      students: [{ user_id: 'p1', name: 'Bayo Ali', email: 'b@x.com', matric_number: 'A12', courses: 2 }],
      entries: ['lecturer_approved', 'lecturer_declined', 'course_reassigned'].map((action) => ({ id: action, action, actor_name: 'Ada', details: {} })),
      notices: [], items: [], signals: [],
      groups: [group, { ...group, id: 'g2', my_status: 'requested' }],
      courses: [group, { ...group, id: 'g2', my_status: 'requested' }],
      course: group,
      members: [{ user_id: 'p2', name: 'Ada Obi', role: 'lecturer', status: 'active' }],
      contacts: [],
    };
  }),
}));

const lecture = {
  id: 'l1', courseId: 'c1', courseCode: 'MTH SS2', courseTitle: 'Algebra', createdAt: '2026-12-01T10:00:00Z', durationSeconds: 60, status: 'ready', seenAt: 'x',
  analysis: {
    source: 'server', title: 'MTH SS2 lecture', summary: 'Solving for x', transcript: [], concepts: [], questions: [], flashcards: [], notes: [],
    notesPending: 'The transcript is too short to make notes from. Record a little more of the lecture next time.',
  },
} as unknown as Lecture;

const slot = { id: 's1', day: 'Mon', start_time: '09:00', end_time: '10:00', venue: 'Room 4' };
const taught = {
  id: 'c1', code: 'MTH SS2', title: 'Algebra', level: null, enrolled_count: 3, cohort_size: 4, published_items: 1,
  former_staff: true, lecturer_user_id: null, lecturer_name: null, slots: [slot],
};
const actions = { reload: jest.fn(), reassign: jest.fn(), setVerified: jest.fn(), decideRequest: jest.fn() };
const teachActions = Object.fromEntries(
  ['updateProfile', 'setCourses', 'addAnnouncement', 'deleteAnnouncement', 'addAssessment', 'saveQuiz', 'deleteQuiz', 'savePack', 'deletePack'].map((k) => [k, jest.fn()])
);

function setUp(empty: boolean) {
  mockEmpty = empty;
  mockSchool = {
    ...actions, status: 'ready', error: '', institutionId: 's1',
    hierarchy: {
      id: 's1', name: '', code: '', domain: '',
      faculties: empty ? [] : [{ id: 'f1', name: 'Senior', code: '', departments: [{ id: 'd1', name: 'Science', code: '', programs: empty ? [] : [{ id: 'p', name: 'SS2' }] }, { id: 'd2', name: 'Arts', code: '', programs: [] }] }],
    },
    courses: empty ? [] : [taught],
    lecturers: empty ? [] : [{ user_id: 't1', title: null, full_name: null, department: 'Science', verification: 'pending' }],
    requests: [], accounts: [], can: () => true,
    overview: {
      institution_id: 's1', institution_name: 'Hill School', institution_kind: 'university', whole_school: true, scope: null, quiet_after_days: 14, unplaced_courses: 2,
      totals: { students: 3, lecturers: 1, classes: 1, courses: 2, without_lecturer: 1, quiet: 1, open_reviews: 1 },
      departments: empty ? [] : [{ id: 'd1', name: 'Science', faculty_id: 'f1', faculty: 'Senior', lecturers: 2, courses: 2, without_lecturer: 1, quiet: 1, open_reviews: 0 }],
    },
  };
  mockTeaching = {
    ...teachActions,
    profile: { title: 'Mrs.', fullName: '', staffId: 'S1', department: 'Science', verified: false, onboarded: true },
    courses: empty ? [] : [{ id: 'c1', code: 'MTH SS2', title: 'Algebra', level: '', cohortSize: 4, slots: [{ id: 's1', day: 'Mon', startTime: '09:00 AM', endTime: '10:00 AM', venue: 'Room 4' }] }],
    quizzes: [], packs: [], assessments: [], announcements: [],
  };
  mockLectures = empty ? [] : [lecture];
}

/** Everything a person can see or hear: text, placeholders and spoken labels. */
function said(node: any): string[] {
  if (node === null || node === undefined) return [];
  if (typeof node === 'string') return [node];
  if (Array.isArray(node)) return node.flatMap(said);
  const { accessibilityLabel, accessibilityHint, placeholder } = node.props ?? {};
  const kids = node.children ?? [];
  const own = kids.length && kids.every((k: unknown) => typeof k === 'string') ? [kids.join('')] : kids.flatMap(said);
  return [accessibilityLabel, accessibilityHint, placeholder, ...own].filter((x): x is string => typeof x === 'string');
}

const UNIVERSITY_WORD = /lectur|\bcourses?\b|semester|matric|universit|facult|programme|school board|\bdeans?\b|vice-chancellor|\b[1-5]00L\b/i;

type Case = [name: string, load: () => React.ComponentType, params?: Record<string, string>, role?: string];
const SCREENS: Case[] = [
  ['school tabs', () => require('@/app/institution/_layout').default, {}, 'institution'],
  ['school overview', () => require('@/app/institution/index').default, {}, 'institution'],
  ['school academics', () => require('@/app/institution/academics').default, {}, 'institution'],
  ['school analytics', () => require('@/app/institution/analytics').default, {}, 'institution'],
  ['school settings', () => require('@/app/institution/settings').default, {}, 'institution'],
  ['intelligence', () => require('@/app/admin/intelligence').default, {}, 'institution'],
  ['staff', () => require('@/app/admin/lecturers').default, {}, 'institution'],
  ['students', () => require('@/app/admin/students').default, {}, 'institution'],
  ['research', () => require('@/app/admin/research').default, {}, 'institution'],
  ['one subject', () => require('@/app/admin/course/[id]').default, { id: 'c1' }, 'institution'],
  ['one section', () => require('@/app/admin/faculty/[id]').default, { id: 'f1' }, 'institution'],
  ...['institution', 'staff', 'notifications', 'audit', 'roles'].map(
    (section): Case => [`settings: ${section}`, () => require('@/app/admin/settings/[section]').default, { section }, 'institution']
  ),
  ['roles', () => require('@/app/admin/people').default, {}, 'institution'],
  ['reviews', () => require('@/app/admin/reviews').default, {}, 'institution'],
  ['my parents', () => require('@/app/profile/parents').default, {}, 'student'],
  ['teacher tabs', () => require('@/app/lecturer/_layout').default],
  ['teacher today', () => require('@/app/lecturer/index').default],
  ['teacher courses', () => require('@/app/lecturer/courses').default],
  ['teacher insights', () => require('@/app/lecturer/insights').default],
  ['teacher tools', () => require('@/app/lecturer/tools').default],
  ['teacher profile', () => require('@/app/lecturer/profile').default],
  ['announcement', () => require('@/app/teach/announcement').default],
  ['assessment', () => require('@/app/teach/assessment').default],
  ['teach one course', () => require('@/app/teach/course/[id]').default, { id: 'c1' }],
  ['new quiz', () => require('@/app/teach/quiz/new').default],
  ['revision', () => require('@/app/teach/revision/[id]').default, { id: 'new' }],
  ['teacher setup', () => require('@/app/onboarding/lecturer-setup').default],
  ['role select', () => require('@/app/onboarding/role-select').default],
  ['switch account', () => require('@/app/accounts').default],
  ['groups', () => require('@/app/groups/index').default],
  ['one group', () => require('@/app/groups/[id]').default, { id: 'g1' }],
  ['recording', () => require('@/app/lecture-recording').default],
  ['one recording', () => require('@/app/lecture/[id]').default, { id: 'l1' }],
];

// The first draw of a screen also loads its code, which is slow on a busy machine.
jest.setTimeout(60_000);

async function draw(load: () => React.ComponentType, kind: SchoolKind): Promise<string[]> {
  const Screen = load();
  (mockSchool.overview as { institution_kind: string }).institution_kind = kind;
  const view = await render(
    <SchoolWordsContext.Provider value={schoolWords(kind)}>
      <Screen />
    </SchoolWordsContext.Provider>
  );
  await act(async () => void (await new Promise((r) => setTimeout(r, 10))));
  const all = said(screen.toJSON());
  await view.unmount();
  return all;
}

describe.each([
  ['with data', false],
  ['empty', true],
])('%s', (_label, empty) => {
  it.each(SCREENS)('%s', async (_name, load, params = {}, role = 'lecturer') => {
    setUp(empty);
    mockParams = params;
    mockRole = role;

    const secondary = await draw(load, 'secondary');
    expect(secondary.length).toBeGreaterThan(0);
    expect(secondary.filter((t) => UNIVERSITY_WORD.test(t))).toEqual([]);

    // The university version says the same things, in the words the app always had.
    const university = await draw(load, 'university');
    expect(university.join('\n')).not.toMatch(/\bteachers?\b|\bsubjects\b|\blessons?\b|admission number|principal/i);
  });
});
