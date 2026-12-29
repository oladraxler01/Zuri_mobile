/**
 * Google Play readiness: working legal links, the 18+ wording, a Report option on
 * AI study material, "Ask classmates" hidden, an honest calendar, and Android config.
 */
import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import './helpers/unhurried';
import WelcomeScreen from '@/app/onboarding/welcome';
import ClassmatesLayout from '@/app/classmates/_layout';
import MonthScreen from '@/app/month';
import LectureScreen from '@/app/lecture/[id]/index';
import MaterialPractiseScreen from '@/app/material/[id]/practise';
import { CardRunner } from '@/components/study/card-runner';
import { IdeaRunner } from '@/components/study/idea-runner';
import { NoteLayer } from '@/components/study/note-layer';
import { QuizRunner } from '@/components/study/quiz-runner';
import { ClassChangeCard } from '@/components/academic/class-change';
import { FEATURES } from '@/constants/features';
import { apiRequest } from '@/services/api-client';
import type { Lecture, LectureQuestion } from '@/types/lecture';
import type { MaterialAnalysis } from '@/types/material';
import type { CalendarEvent } from '@/types/planner';

const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => false };
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  const { createElement } = jest.requireActual('react');
  return {
    useLocalSearchParams: () => ({ id: 'local1' }),
    useRouter: () => mockRouter,
    get router() {
      return mockRouter;
    },
    Redirect: ({ href }: { href: string }) => createElement(Text, null, `redirect:${href}`),
    Stack: () => createElement(Text, null, 'classmates screens'),
  };
});
// The welcome screen only fades in; Reanimated's native part isn't available in Jest.
jest.mock('react-native-reanimated', () => ({
  __esModule: true,
  default: { View: jest.requireActual('react-native').View },
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: () => ({}),
  withTiming: (v: number) => v,
  withDelay: (_: number, v: number) => v,
  Easing: { out: () => undefined, cubic: undefined, bezier: () => undefined, ease: undefined },
}));
jest.mock('@/hooks/use-zuri-fonts', () => ({ useZuriFonts: () => [true] }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/components/ai-quota-note', () => ({ AIQuotaNote: () => null }));
jest.mock('@/services/feature-flags', () => ({ useFlag: () => true, loadFlags: async () => ({}) }));
jest.mock('@/services/api-client', () => ({
  ...jest.requireActual('@/services/api-client'),
  apiRequest: jest.fn(() => Promise.resolve({})),
}));
jest.mock('@/context/academic-context', () => ({
  useAcademic: () => ({ state: { courses: [], timetable: [], preferences: { weeklyStudyHours: 10 } } }),
}));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Directory: jest.fn(), Paths: {} }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: () => Promise.resolve(false) }));
jest.mock('@/components/recording-sync', () => ({ RecordingSyncRow: () => null }));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ role: 'student', user: null }), ROLE_HOME: {} }));
let mockLecture: unknown;
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ loaded: true, lectures: [], getLecture: () => mockLecture }) }));
let mockMaterial: unknown;
jest.mock('@/context/materials-context', () => ({ useMaterials: () => ({ loaded: true, materials: [], getMaterial: () => mockMaterial, updateMaterial: jest.fn() }) }));
jest.mock('@/context/progress-context', () => ({ useProgress: () => ({ events: [], log: jest.fn() }) }));
jest.mock('@/components/sharing/share-sheet', () => ({ ShareSheet: () => null, shareOptions: () => [] }));
let mockCalendar: CalendarEvent[] = [];
jest.mock('@/context/planner-context', () => ({ usePlanner: () => ({ assessments: [], calendar: mockCalendar }) }));

const mockApi = apiRequest as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockCalendar = [];
  FEATURES.classmates = false;
});

/** Press the n-th Report link, pick a reason, send; returns what the server got. */
async function sendReport(index = 0) {
  await fireEvent.press(screen.getAllByLabelText('Report this answer')[index]);
  await fireEvent.press(screen.getByText('It’s harmful'));
  await fireEvent.press(screen.getByText('Send report'));
  await waitFor(() => expect(mockApi).toHaveBeenCalled());
  const [path, options] = mockApi.mock.calls[0];
  expect(path).toBe('/academic/ai-reports');
  return options.body;
}

const question: LectureQuestion = { id: 'q1', question: 'What is a stack?', options: ['LIFO', 'FIFO'], correctIndex: 0, explanation: 'Last in, first out.' };

const lecture = {
  id: 'local1',
  serverId: 'srv1',
  courseCode: 'CSC 201',
  courseTitle: 'Data Structures',
  createdAt: '2026-12-01T09:00:00Z',
  durationSeconds: 60,
  status: 'ready',
  seenAt: '2026-12-01T10:00:00Z',
  analysis: {
    source: 'server',
    title: 'Stacks',
    summary: 'A summary of stacks.',
    transcript: [],
    concepts: [{ id: 'c1', title: 'Stack', summary: 'A LIFO list', icon: 'bulb-outline' }],
    questions: [question],
    flashcards: [{ question: 'Push?', answer: 'Adds to the top' }],
    notes: [],
  },
} as Lecture;

describe('Welcome screen', () => {
  it('opens the live app terms and app privacy policy', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<WelcomeScreen />);
    await fireEvent.press(screen.getByText('Terms'));
    await fireEvent.press(screen.getByText('Privacy Policy'));
    expect(open.mock.calls.map((c) => c[0])).toEqual(['https://zurilearn.com/terms', 'https://zurilearn.com/app-privacy']);
  });

  it('says accounts are for people aged 18 or over', async () => {
    await render(<WelcomeScreen />);
    expect(screen.getByText(/you confirm you’re 18 or over and agree to the/)).toBeTruthy();
  });
});

describe('Report on AI study material', () => {
  const nothing = () => {};

  it('lecture notes', async () => {
    await render(<NoteLayer note={{ heading: 'Stacks', points: ['Last in, first out'] }} refId="srv1" onLeave={nothing} />);
    expect(await sendReport()).toMatchObject({ surface: 'notes', reason: 'harmful', content_ref: 'srv1', content_excerpt: 'Stacks\nLast in, first out' });
  });

  it('lecture summary', async () => {
    mockLecture = lecture;
    await render(<LectureScreen />);
    await fireEvent.press(screen.getByText('What was it about?'));
    expect(await sendReport()).toMatchObject({ surface: 'summary', content_ref: 'srv1', content_excerpt: 'A summary of stacks.' });
  });

  it('key ideas, under Learn more', async () => {
    await render(<IdeaRunner ideas={[{ title: 'Stack', summary: 'A LIFO list' }]} surface="notes" refId="srv1" onLeave={nothing} onAsk={nothing} finish={{ label: 'Done', onPress: nothing }} />);
    await fireEvent.press(screen.getByText('Learn more'));
    expect(await sendReport()).toMatchObject({ surface: 'notes', content_ref: 'srv1', content_excerpt: 'Stack: A LIFO list' });
  });

  it('flashcards, one report per card', async () => {
    const cards = [
      { question: 'F1', answer: 'B1' },
      { question: 'F2', answer: 'B2' },
    ];
    await render(<CardRunner cards={cards} refId="mat1" onLeave={nothing} />);
    await fireEvent.press(screen.getByText('Show answer'));
    expect(await sendReport()).toMatchObject({ surface: 'flashcards', content_ref: 'mat1', content_excerpt: 'F1\nB1' });
    await fireEvent.press(screen.getByText('Done'));
    expect(screen.getByText('Reported')).toBeTruthy();
    // The next card can be reported too.
    await fireEvent.press(screen.getByText('I knew it'));
    await fireEvent.press(screen.getByText('Show answer'));
    expect(screen.getByLabelText('Report this answer')).toBeTruthy();
  });

  it('quiz questions, with their answer', async () => {
    const onFinish = jest.fn();
    await render(<QuizRunner questions={[question]} refId="srv1" onFinish={onFinish} onLeave={nothing} leaveLabel="Done with quiz" />);
    await fireEvent.press(screen.getByText('LIFO'));
    const body = await sendReport();
    expect(body).toMatchObject({ surface: 'quiz', content_ref: 'srv1' });
    expect(body.content_excerpt).toContain('What is a stack?');
    expect(body.content_excerpt).toContain('Answer: LIFO');
    await fireEvent.press(screen.getByText('Done'));
    await fireEvent.press(screen.getByText('See how you did'));
    expect(screen.getByText('1 of 1')).toBeTruthy();
    expect(onFinish).toHaveBeenCalledWith(1, 1);
  });

  it('exam questions, with their model answer', async () => {
    mockMaterial = {
      id: 'local1',
      serverId: 'mat1',
      status: 'ready',
      analysis: { source: 'server', title: 'Notes', summary: '', concepts: [], passages: [], questions: [], examQuestions: [{ question: 'Explain stacks', marks: 5, modelAnswer: 'LIFO', markingGuide: ['Says LIFO'] }] } as unknown as MaterialAnalysis,
    };
    await render(<MaterialPractiseScreen />);
    await fireEvent.press(screen.getByText('Exam-style'));
    await fireEvent.press(screen.getByText('Show the model answer'));
    expect(await sendReport()).toMatchObject({ surface: 'quiz', content_ref: 'mat1', content_excerpt: 'Explain stacks\nLIFO\nSays LIFO' });
  });
});

describe('Ask classmates is off', () => {
  const slot = { id: 's1', serverId: 'srv-s1', courseId: 'c1', courseCode: 'CSC 201', day: 'Mon', startTime: '08:00 AM', endTime: '10:00 AM', venue: 'LT1' } as any;
  const course = { id: 'c1', serverId: 'srv-c1', code: 'CSC 201', title: 'Data Structures' } as any;

  it('links to its screens go Home instead of crashing', async () => {
    await render(<ClassmatesLayout />);
    expect(screen.getByText('redirect:/')).toBeTruthy();
  });

  it('opens its screens again when the flag is on', async () => {
    FEATURES.classmates = true;
    await render(<ClassmatesLayout />);
    expect(screen.getByText('classmates screens')).toBeTruthy();
  });

  it('is not offered on the class change card', async () => {
    const { unmount } = await render(<ClassChangeCard slot={slot} course={course} date={new Date(2026, 11, 14)} />);
    expect(screen.getByText('Cancelled')).toBeTruthy();
    expect(screen.queryByText(/classmates/i)).toBeNull();
    await unmount();
    FEATURES.classmates = true;
    await render(<ClassChangeCard slot={slot} course={course} date={new Date(2026, 11, 14)} />);
    expect(screen.getByText('Missed it? Ask classmates')).toBeTruthy();
  });
});

describe('University calendar', () => {
  it('says there are no dates yet, never sample ones', async () => {
    await render(<MonthScreen />);
    expect(screen.getByText(/No university dates yet/)).toBeTruthy();
    expect(screen.queryByText(/sample/i)).toBeNull();
  });

  it('lists real dates when there are some', async () => {
    mockCalendar = [{ id: 'real1', title: 'Second semester starts', date: '2027-01-11', kind: 'event' } as unknown as CalendarEvent];
    await render(<MonthScreen />);
    await fireEvent.press(screen.getByText('University dates'));
    expect(screen.getByText('Second semester starts')).toBeTruthy();
    expect(screen.queryByText(/No university dates yet/)).toBeNull();
  });
});

describe('Android config', () => {
  /* eslint-disable @typescript-eslint/no-require-imports */
  const withEnvironment = require('../../app.config.js');
  const { expo } = require('../../app.json');
  /* eslint-enable @typescript-eslint/no-require-imports */
  const saved = { ...process.env };
  afterEach(() => {
    process.env = { ...saved };
  });
  const blocked = (profile?: string, appEnv?: string) => {
    process.env = { ...saved };
    delete process.env.EAS_BUILD_PROFILE;
    delete process.env.EXPO_PUBLIC_APP_ENV;
    if (profile) process.env.EAS_BUILD_PROFILE = profile;
    if (appEnv) process.env.EXPO_PUBLIC_APP_ENV = appEnv;
    return withEnvironment({ config: expo }).android.blockedPermissions ?? [];
  };

  it('keeps "draw over other apps" only in development builds', () => {
    const overlay = 'android.permission.SYSTEM_ALERT_WINDOW';
    expect(blocked('production', 'production')).toContain(overlay);
    expect(blocked('preview', 'preview')).toContain(overlay);
    expect(blocked()).toContain(overlay);
    expect(blocked('development', 'development')).not.toContain(overlay);
    expect(blocked(undefined, 'development')).not.toContain(overlay);
  });

  it('can record with the phone locked, and asks for no background playback', () => {
    const [, audio] = expo.plugins.find((p: unknown) => Array.isArray(p) && p[0] === 'expo-audio');
    expect(audio).toMatchObject({ enableBackgroundRecording: true, enableBackgroundPlayback: false });
    // Google Play then needs the foreground-service declaration: docs/store/PLAY_FOREGROUND_SERVICE.md.
    // Builds up to 1.3.1 lack the permission, so this JavaScript must not reach them as an update.
    const [major, minor] = expo.version.split('.').map(Number);
    expect(major > 1 || (major === 1 && minor >= 4)).toBe(true);
    expect(expo.runtimeVersion).toEqual({ policy: 'appVersion' });
  });
});
