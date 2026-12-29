/** The chat: dictation stays in the message box, old chats are in the side panel, and nothing starts a chat you didn't ask for. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AskScreen from '@/app/ask';
import { ConversationsProvider, useConversations } from '@/context/conversations-context';
import { askZuriStream } from '@/services/ai-api';
import { resetAllData } from '@/utils/reset';

let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
let mockHear: { onResult: (t: string, f: boolean) => void; onEnd: () => void; onError: (c: string) => void };
const mockRec = { start: jest.fn(), abort: jest.fn() };
const mockCopy = jest.fn(async (_: string) => true);
let mockAllowed = true;
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a), canGoBack: () => true, back: jest.fn() }, useLocalSearchParams: () => mockParams }));
jest.mock('expo-image-picker', () => ({}));
jest.mock('expo-image-manipulator', () => ({ SaveFormat: {} }));
jest.mock('expo-file-system', () => ({ Directory: class { exists = false; }, File: class {}, Paths: { document: '', cache: '' } }));
jest.mock('expo-clipboard', () => ({ setStringAsync: (t: string) => mockCopy(t) }));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAvoidingView: jest.requireActual('react-native').View }));
jest.mock('@/context/academic-context', () => {
  const state = { courses: [{ id: 'c1', code: 'CSC 301', title: 'Algorithms' }], timetable: [], preferences: {} };
  return { useAcademic: () => ({ state }) };
});
jest.mock('@/context/lectures-context', () => {
  const lectures = [{ id: 'l1', courseId: 'c1', analysis: { title: 'Sorting', transcript: [], concepts: [], notes: [], questions: [], flashcards: [], summary: '' } }];
  return { useLectures: () => ({ lectures }) };
});
jest.mock('@/context/materials-context', () => ({ useMaterials: () => ({ materials: [], getMaterial: () => undefined }) }));
jest.mock('@/context/planner-context', () => ({ usePlanner: () => ({ assessments: [] }) }));
jest.mock('@/context/research-context', () => ({ useResearch: () => ({ projects: [], projectPapers: [] }) }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('@/services/feature-flags', () => ({ useFlag: () => true }));
jest.mock('@/services/ai-api', () => ({ askZuriStream: jest.fn(async () => 'A heap is a **tree**.'), searchMaterial: jest.fn() }));
jest.mock('@/services/academic-api', () => ({ chatWithCoursePartner: jest.fn() }));
jest.mock('@/services/phase3/conversations', () => ({ convKey: (x: string) => x, createConversationsAdapter: () => ({}), conversationsSync: { attach: () => () => {}, schedule: jest.fn(), enqueue: jest.fn() } }));
jest.mock('@/components/ai-quota-note', () => ({ AIQuotaNote: () => null }));
jest.mock('@/components/partner-widget', () => ({ PartnerWidget: () => null }));
jest.mock('@/components/report-answer', () => ({ ReportAnswer: () => null }));
jest.mock('@/hooks/use-live-transcript', () => ({ liveTranscriptionAvailable: () => true }));
jest.mock('@/services/voice/native', () => ({
  voiceAvailable: () => true,
  requestVoicePermission: async () => mockAllowed,
  createRecognizer: () => ({ ...mockRec, subscribe: (e: typeof mockHear) => ((mockHear = e), () => {}) }),
}));

const chat = (id: string, title: string, over = {}) => ({
  id, title, scope: {}, saved: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  messages: [{ role: 'user', text: title }, { role: 'zuri', text: `About ${title}` }], ...over,
});
let store: ReturnType<typeof useConversations>;
// eslint-disable-next-line react-hooks/globals -- the test reads the store from outside
const Peek = () => ((store = useConversations()), null);
const settle = (ms = 80) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const open = async (saved: object[] = [], params = {}) => {
  mockParams = params;
  await AsyncStorage.setItem('lexi.conversations.v1', JSON.stringify(saved));
  const view = await render(<ConversationsProvider><Peek /><AskScreen /></ConversationsProvider>);
  await settle();
  return view;
};
const box = () => screen.getByLabelText('Your question');
const press = async (name: string) => {
  await fireEvent.press(screen.getByRole('button', { name }));
  await settle();
};
const send = async (text: string) => {
  await fireEvent.changeText(box(), text);
  await press('Send');
};

// A draft is written a moment after the last letter: let it finish before the next file's tests.
afterAll(() => new Promise((done) => setTimeout(done, 400)));
beforeEach(async () => {
  jest.clearAllMocks();
  mockAllowed = true;
  await resetAllData(); // the words in the box too
  jest.clearAllMocks();
});

it('writes what you say into the box, on the same screen, after what you typed', async () => {
  await open();
  await fireEvent.changeText(box(), 'Please');
  await press('Speak instead of typing');
  await act(async () => mockHear.onResult('explain heaps', false));
  expect(box().props.value).toBe('Please explain heaps');
  await act(async () => mockHear.onResult('explain heaps', true));
  await act(async () => mockHear.onResult('simply', true));
  await press('Stop dictating');
  expect(box().props.value).toBe('Please explain heaps simply');
  expect(mockRec.abort).toHaveBeenCalled();
  expect(mockPush).not.toHaveBeenCalled();
  expect(askZuriStream).not.toHaveBeenCalled(); // you press Send yourself
});

it('says what to do when the microphone is not allowed', async () => {
  mockAllowed = false;
  await open();
  await press('Speak instead of typing');
  expect(screen.getByText(/Allow them in Settings/)).toBeTruthy();
  expect(mockRec.start).not.toHaveBeenCalled();
});

it('opens Talk to Zuri separately, and shows what was said there in this same chat', async () => {
  await open();
  await press('Talk to Zuri, Hands-free, out loud');
  const { conversationId } = mockPush.mock.calls[0][0].params;
  await act(async () => void store.start({ mode: 'everything' }, [{ role: 'user', text: 'What is a stack' }, { role: 'zuri', text: 'Last in, first out' }], conversationId));
  await settle();
  expect(screen.getByText('Last in, first out')).toBeTruthy();
  await send('And a queue?');
  expect(store.conversations).toHaveLength(1);
  expect(store.conversations[0].messages).toHaveLength(4);
});

it('has old chats in the side panel: open one, start a new one, without leaving', async () => {
  await open([chat('a', 'Heaps'), chat('b', 'Graphs')]);
  await press('Chat history');
  await press('Graphs');
  expect(screen.getByText('About Graphs')).toBeTruthy();
  await press('New chat');
  expect(screen.queryByText('About Graphs')).toBeNull();
  expect(screen.getByText('What are you stuck on?')).toBeTruthy();
  expect(mockPush).not.toHaveBeenCalled();
});

it('renames and deletes in the panel, and asks before deleting', async () => {
  await open([chat('a', 'Heaps')], { history: '1' });
  await press('More for Heaps');
  await press('Rename');
  await fireEvent.changeText(screen.getByLabelText('Name'), 'Exam topic');
  await press('Save name');
  expect(store.get('a')!.title).toBe('Exam topic');
  await press('More for Exam topic');
  await press('Delete');
  expect(store.get('a')).toBeTruthy();
  await press('Yes, delete');
  expect(store.get('a')).toBeUndefined();
});

it('keeps one copy of a question that failed and was asked again', async () => {
  (askZuriStream as jest.Mock).mockRejectedValueOnce(new Error('No connection.'));
  await open();
  await send('What is a heap');
  expect(screen.getByText('No connection.')).toBeTruthy();
  await press('Try again');
  expect(store.conversations[0].messages.map((m) => m.text)).toEqual(['What is a heap', 'A heap is a **tree**.']);
  expect(store.conversations).toHaveLength(1);
});

it('shows the answer you already have instead of starting the same chat again', async () => {
  const q = 'Explain Quicksort simply, with an example.';
  await open([chat('a', q, { scope: { courseId: 'c1', mode: 'notes' } })], {});
  await screen.unmount();
  // The saved chats are loaded before the student taps the idea.
  mockParams = { q, courseId: 'c1' };
  const Late = () => (useConversations().conversations.length ? <AskScreen /> : null);
  await AsyncStorage.setItem('lexi.conversations.v1', JSON.stringify([chat('a', q, { scope: { courseId: 'c1', mode: 'notes' } })]));
  await render(<ConversationsProvider><Peek /><Late /></ConversationsProvider>);
  await settle();
  expect(screen.getByText(`About ${q}`)).toBeTruthy();
  expect(askZuriStream).not.toHaveBeenCalled();
});

it('copies an answer as it reads, and puts a question back to be changed', async () => {
  await open();
  await send('What is a heap');
  await press('Copy');
  expect(mockCopy).toHaveBeenCalledWith('A heap is a tree.');
  await press('You asked: What is a heap');
  await press('Edit and ask again');
  expect(box().props.value).toBe('What is a heap');
});

it('keeps a question you typed but did not send', async () => {
  const view = await open();
  await fireEvent.changeText(box(), 'Half a question');
  await view.unmount();
  await open();
  expect(box().props.value).toBe('Half a question');
  await fireEvent.changeText(box(), '');
});
