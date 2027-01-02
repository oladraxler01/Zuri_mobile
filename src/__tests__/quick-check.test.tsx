/** How you learn, phase 1: the quick question before Zuri explains, and what the server is told. */
import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AskScreen from '@/app/ask';
import { ConversationsProvider } from '@/context/conversations-context';
import { askZuriStream } from '@/services/ai-api';
import { apiRequest } from '@/services/api-client';
import { asksToBeTaught } from '@/services/teaching';
import { resetAllData } from '@/utils/reset';

jest.setTimeout(30000);
let mockFlag = true;
jest.mock('expo-router', () => ({ router: { push: jest.fn(), canGoBack: () => true, back: jest.fn() }, useLocalSearchParams: () => ({}) }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: {}, ImageManipulator: {} }));
jest.mock('@/services/timetable-import-api', () => ({ readFileAsBase64: jest.fn() }));
jest.mock('expo-file-system', () => ({ Directory: class { exists = false; }, File: class {}, Paths: { document: '', cache: '' } }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAvoidingView: jest.requireActual('react-native').View }));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn() }));
jest.mock('@/context/academic-context', () => {
  const state = { courses: [{ id: 'c1', serverId: 'srv1', code: 'CSC 301', title: 'Algorithms' }], timetable: [], preferences: {} };
  return { useAcademic: () => ({ state }) };
});
jest.mock('@/context/lectures-context', () => {
  const lectures = [{
    id: 'l1', courseId: 'c1', courseCode: 'CSC 301', status: 'ready',
    analysis: { title: 'Sorting', transcript: [{ start: 0, text: 'Quicksort picks a pivot and partitions the array' }], concepts: [], notes: [], questions: [], flashcards: [], summary: '' },
  }];
  return { useLectures: () => ({ lectures }) };
});
jest.mock('@/context/materials-context', () => ({ useMaterials: () => ({ materials: [], getMaterial: () => undefined }) }));
jest.mock('@/context/planner-context', () => ({ usePlanner: () => ({ assessments: [] }) }));
jest.mock('@/context/research-context', () => ({ useResearch: () => ({ projects: [], projectPapers: [] }) }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('@/services/feature-flags', () => ({ useFlag: (name: string) => name === 'how_you_learn_v1' && mockFlag }));
jest.mock('@/services/ai-api', () => ({ askZuriStream: jest.fn(), searchMaterial: jest.fn() }));
jest.mock('@/services/academic-api', () => ({ chatWithCoursePartner: jest.fn() }));
jest.mock('@/services/phase3/conversations', () => ({ convKey: (x: string) => x, createConversationsAdapter: () => ({}), conversationsSync: { attach: () => () => {}, schedule: jest.fn(), enqueue: jest.fn() } }));
jest.mock('@/components/ai-quota-note', () => ({ AIQuotaNote: () => null }));
jest.mock('@/components/partner-widget', () => ({ PartnerWidget: () => null }));
jest.mock('@/components/report-answer', () => ({ ReportAnswer: () => null }));
jest.mock('@/hooks/use-live-transcript', () => ({ liveTranscriptionAvailable: () => false }));
jest.mock('@/services/voice/native', () => ({ voiceAvailable: () => false }));

const api = apiRequest as jest.Mock;
const answer = askZuriStream as jest.Mock;
const CHECK = { question: 'What does partitioning do?', options: ['Splits around a pivot', 'Merges halves'] };
const settle = (ms = 80) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const App = ({ shown = true }: { shown?: boolean }) => <ConversationsProvider>{shown && <AskScreen />}</ConversationsProvider>;
const ask = async (text: string) => {
  const view = await render(<App />);
  await settle();
  await fireEvent.changeText(screen.getByLabelText('Your question'), text);
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  await settle();
  return view;
};
const sent = () => api.mock.calls.filter(([p]) => String(p).includes('/teaching/')).map(([p, o]) => [p, o.body]);
const TAUGHT = ['/academic/teaching/lessons/tl1/taught', { method: 'explain_first' }];

beforeEach(async () => {
  await resetAllData();
  mockFlag = true;
  api.mockReset().mockResolvedValue({ lesson: { id: 'tl1', topic: 'Quicksort', check: CHECK } });
  answer.mockReset().mockResolvedValue('It picks a pivot.');
});

it('asks one question, then explains, then logs how it was taught', async () => {
  await ask('Explain quicksort');
  expect(screen.getByText(CHECK.question)).toBeTruthy();
  expect(answer).not.toHaveBeenCalled();
  expect(sent()[0][1]).toMatchObject({ course_id: 'srv1', question: 'Explain quicksort', passages: [expect.stringContaining('pivot')] });
  await fireEvent.press(screen.getByRole('button', { name: 'Merges halves' }));
  await waitFor(() => expect(screen.getByText('It picks a pivot.')).toBeTruthy());
  expect(screen.queryByText(CHECK.question)).toBeNull();
  expect(sent().slice(1)).toEqual([['/academic/teaching/lessons/tl1/check', { choice: 1 }], TAUGHT]);
});

it('“Just explain it” goes straight to the answer', async () => {
  await ask('Explain quicksort');
  await fireEvent.press(screen.getByText('Just explain it'));
  await waitFor(() => expect(screen.getByText('It picks a pivot.')).toBeTruthy());
  expect(sent()[1]).toEqual(['/academic/teaching/lessons/tl1/check', { choice: null }]);
});

it('with nothing to ask, there is no question', async () => {
  api.mockResolvedValue({ lesson: { id: 'tl1', topic: 'Quicksort', check: null } });
  await ask('Explain quicksort');
  expect(screen.getByText('It picks a pivot.')).toBeTruthy();
  expect(sent().slice(1)).toEqual([TAUGHT]);
});

it('a server that fails never stops the answer', async () => {
  api.mockRejectedValue(new Error('down'));
  await ask('Explain quicksort');
  expect(screen.getByText('It picks a pivot.')).toBeTruthy();
  expect(sent()).toHaveLength(1);
});

it('an answer that failed is not logged as taught', async () => {
  api.mockResolvedValue({ lesson: { id: 'tl1', topic: 'Quicksort', check: null } });
  answer.mockRejectedValue(new Error('AI down'));
  await ask('Explain quicksort');
  expect(sent()).toHaveLength(1);
});

it.each([
  ['the flag is off', 'Explain quicksort', false],
  ['it is a quick fact', 'What is the quicksort pivot?', true],
  ['the notes don’t cover it', 'Explain photosynthesis', true],
])('stays out of the way when %s', async (_, question, flag) => {
  mockFlag = flag;
  await ask(question);
  expect(sent()).toEqual([]);
  expect(answer).toHaveBeenCalledTimes(1);
});

it('leaving while it asks still gets the answer written, and the question isn’t counted as skipped', async () => {
  const view = await ask('Explain quicksort');
  await view.rerender(<App shown={false} />);
  await settle();
  expect(answer).toHaveBeenCalledTimes(1);
  expect(sent().slice(1)).toEqual([TAUGHT]);
});

it('Stop while it asks stops', async () => {
  await ask('Explain quicksort');
  await fireEvent.press(screen.getByRole('button', { name: /Stop/ }));
  await settle();
  expect(screen.queryByText(CHECK.question)).toBeNull();
  expect(answer).not.toHaveBeenCalled();
  expect(sent()).toHaveLength(1);
});

it('knows when it is being asked to teach', () => {
  for (const q of ['Explain heaps', 'why is it slow', 'I don’t get recursion', 'how does a heap work']) expect(asksToBeTaught(q)).toBe(true);
  for (const q of ['When is the test?', 'Define a heap', 'Quiz me']) expect(asksToBeTaught(q)).toBe(false);
});
