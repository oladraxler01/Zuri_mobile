/** Check-in, today and the school report as people use them. */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import CheckInScreen from '@/app/companion/check-in';
import TodayScreen from '@/app/companion/index';
import { SchoolReportPanel } from '@/components/admin/school-report-panel';
import { getDailyQuestion, loadCompanion } from '@/services/companion';
import { apiRequest } from '@/services/api-client';

jest.setTimeout(20_000);
let mockFlag = true;
const mockLog = jest.fn();
let mockParams: Record<string, string> = {};
let mockLectures: unknown[] = [];

jest.mock('react-native-keyboard-controller', () => ({ KeyboardAwareScrollView: 'ScrollView' }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => mockParams }));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn() }));
jest.mock('@/services/feature-flags', () => ({ useFlag: () => mockFlag }));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ lectures: mockLectures }) }));
jest.mock('@/context/progress-context', () => ({ useProgress: () => ({ events: [], log: mockLog }) }));
jest.mock('@/context/institution-context', () => ({ useInstitution: () => ({ institutionId: 'inst' }) }));
jest.mock('@/context/academic-context', () => ({
  useAcademic: () => ({
    state: {
      courses: [{ id: 'c1', code: 'CSC 301' }],
      timetable: [{ id: 's1', serverId: 'srv1', courseId: 'c1', courseCode: 'CSC 301', day: 'Mon', startTime: '09:00 AM', endTime: '11:00 AM', venue: 'Lab 2' }],
    },
  }),
}));

const api = apiRequest as jest.Mock;
beforeEach(async () => {
  api.mockReset();
  mockLog.mockReset();
  mockFlag = true;
  mockLectures = [];
  await loadCompanion();
});

it('one tap tells Zuri, and shows only counts from classmates', async () => {
  mockParams = { serverSlotId: 'srv1', date: '2026-09-07' };
  api.mockResolvedValue({ classmates: { holding: 0, cancelled: 3, moved: 0, venue: null } });
  await render(<CheckInScreen />);
  await fireEvent.press(screen.getByText('No, it’s cancelled'));
  await waitFor(() => expect(screen.getByText(/So far, you included: 3 people said it’s cancelled\./)).toBeTruthy());
  expect(api).toHaveBeenCalledWith('/academic/companion/check-in', { method: 'POST', body: { slot_id: 'srv1', date: '2026-09-07', status: 'cancelled' } });
});

it('a new venue needs a name, and an offline answer is still kept', async () => {
  mockParams = { slotId: 's1', date: '2026-09-14' };
  api.mockRejectedValue(new Error('offline'));
  await render(<CheckInScreen />);
  await fireEvent.press(screen.getByText('Something else'));
  await fireEvent.press(screen.getByText('The venue changed'));
  await waitFor(() => expect(screen.getByLabelText('New venue')).toBeTruthy());
  await fireEvent.press(screen.getByText('Save'));
  expect(api).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('New venue'), 'Hall B');
  await fireEvent.press(screen.getByText('Save'));
  await waitFor(() => expect(screen.getByText(/Saved on this phone/)).toBeTruthy());
  expect(screen.getByText(/You said the venue changed\./)).toBeTruthy();
});

it('says so when the class is no longer on the timetable', async () => {
  mockParams = { slotId: 'gone' };
  await render(<CheckInScreen />);
  expect(screen.getByText('This class isn’t on your timetable')).toBeTruthy();
});

it('answers the question of the day once and counts it', async () => {
  api.mockResolvedValue({ question: { id: 'q', course_id: 'x', course_code: 'CSC 301', topic: 'Heaps', question: 'What is a heap?', options: ['A tree', 'A list'], answer_index: 0, explanation: 'Ordered by level.' } });
  await render(<TodayScreen />);
  await waitFor(() => expect(screen.getByText('What is a heap?')).toBeTruthy());
  await fireEvent.press(screen.getByText('Answer it'));
  await fireEvent.press(screen.getByText('A list'));
  expect(mockLog).toHaveBeenCalledTimes(1);
  expect(mockLog.mock.calls[0][0]).toMatchObject({ type: 'quiz-answer', correct: false, courseId: 'c1', concept: 'Heaps' });
  // The choices are gone, so it can't be answered twice; the right answer is shown.
  expect(screen.queryByText('A list')).toBeNull();
  expect(screen.getByText(/A tree/)).toBeTruthy();
  await fireEvent.press(screen.getByText('Next'));
  expect(screen.getByText(/Today is counted/)).toBeTruthy();
});

it('sends the answer to the server, and again later if it didn’t get there', async () => {
  const q = { id: 'q9', course_id: 'x', course_code: 'CSC 301', topic: 'Tries', question: 'What is a trie?', options: ['A tree', 'A list'], answer_index: 0, explanation: '' };
  api.mockImplementation(async (path: string) => {
    if (path.endsWith('/answer')) throw new Error('offline');
    return { question: q };
  });
  await render(<TodayScreen />);
  await waitFor(() => expect(screen.getByText('What is a trie?')).toBeTruthy());
  await fireEvent.press(screen.getByText('Answer it'));
  await fireEvent.press(screen.getByText('A tree'));
  const sends = () => api.mock.calls.filter(([p]) => p === '/academic/companion/question/q9/answer');
  await waitFor(() => expect(sends()).toHaveLength(1));
  expect(sends()[0][1]).toEqual({ method: 'POST', body: { choice: 0 } });
  api.mockResolvedValue({ question: null });
  await act(async () => void (await getDailyQuestion()));
  expect(sends()).toHaveLength(2);
  await act(async () => void (await getDailyQuestion()));
  expect(sends()).toHaveLength(2);
});

it('a question answered on another device isn’t asked again', async () => {
  api.mockResolvedValue({ question: { id: 'q8', course_id: 'x', course_code: 'CSC 301', topic: 'Graphs', question: 'What is a graph?', options: ['Nodes', 'A list'], answer_index: 0, explanation: '', answered_choice: 1 } });
  await render(<TodayScreen />);
  await waitFor(() => expect(screen.getByText(/Today is counted/)).toBeTruthy());
  expect(screen.queryByText('Answer it')).toBeNull();
});

it('falls back to the student’s own notes without the server', async () => {
  mockFlag = false;
  mockLectures = [{ id: 'l1', courseId: 'c1', courseCode: 'CSC 301', status: 'ready', createdAt: '2026-09-01', analysis: { source: 'server', concepts: [], questions: [{ id: '1', question: 'Mine?', options: ['Yes', 'No'], correctIndex: 0, explanation: '' }] } }];
  await render(<TodayScreen />);
  expect(screen.getByText('Mine?')).toBeTruthy();
  expect(api).not.toHaveBeenCalled();
});

it('school report shows the figures, and an error can be retried', async () => {
  api.mockRejectedValueOnce(new Error('No connection'));
  await render(<SchoolReportPanel />);
  await waitFor(() => expect(screen.getByText('No connection')).toBeTruthy());
  api.mockResolvedValue({ from: 'a', to: 'b', days: 7, activity: null, note: 'Ask, don’t assume.', topics: [], insights: ['Students reported 1 of 4 checked classes as cancelled.'], classes: [{ course_id: 'c', course_code: 'CSC 301', title: '', held: 3, cancelled: 1, moved: 0, unclear: 0 }] });
  await act(async () => { await fireEvent.press(screen.getByText('Try again')); });
  await waitFor(() => expect(screen.getByText('CSC 301: 3 held, 1 cancelled, 0 moved')).toBeTruthy());
});
