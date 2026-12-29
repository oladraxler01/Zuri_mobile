/** The chat when things go wrong: weak network, impatient taps, leaving half-way, full histories. Numbered as in docs/CHAT_AUDIT.md. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import AskScreen from '@/app/ask';
import { ConversationsProvider, useConversations } from '@/context/conversations-context';
import { askZuriStream } from '@/services/ai-api';
import { closeDrafts } from '@/services/chat-drafts';
import { resetAllData } from '@/utils/reset';

// Whole chats, with real waits: slow computers need more than five seconds.
jest.setTimeout(30000);

let mockParams: Record<string, string> = {};
const mockPush = jest.fn();
let mockHear: { onResult: (t: string, f: boolean) => void; onEnd: () => void; onError: (c: string) => void };
const mockRec = { start: jest.fn(), abort: jest.fn() };
const mockCopy = jest.fn(async (_: string) => true);
let mockAllowed = true;
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a), canGoBack: () => true, back: jest.fn() }, useLocalSearchParams: () => mockParams }));
const mockPicker = { camera: jest.fn(), gallery: jest.fn(), file: jest.fn(), allowed: true };
let mockOnline = true;
let mockBusy = false;
const mockLost = new Set<string>();
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: async () => ({ granted: mockPicker.allowed }),
  launchCameraAsync: () => mockPicker.camera(),
  launchImageLibraryAsync: (o: unknown) => mockPicker.gallery(o),
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: () => mockPicker.file() }));
jest.mock('expo-image-manipulator', () => ({
  SaveFormat: { JPEG: 'jpeg' },
  ImageManipulator: { manipulate: (uri: string) => ({ resize: jest.fn(), renderAsync: async () => ({ saveAsync: async () => ({ uri }) }) }) },
}));
jest.mock('@/services/recording/busy', () => ({ isRecordingBusy: () => mockBusy, onRecordingBusyChange: () => () => {} }));
jest.mock('@/services/timetable-import-api', () => ({
  readFileAsBase64: async (uri: string) => {
    if (mockLost.has(uri)) throw new Error('gone');
    return `data:image/jpeg;base64,${uri}`;
  },
}));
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
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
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

beforeEach(async () => {
  jest.clearAllMocks();
  mockAllowed = mockOnline = mockPicker.allowed = true;
  mockBusy = false;
  mockLost.clear();
  (askZuriStream as jest.Mock).mockReset().mockResolvedValue('A heap is a **tree**.');
  await resetAllData(); // the words in the box too
  jest.clearAllMocks();
});

/** An answer the test finishes when it wants to. Stopping gives back what had arrived, as the real one does. */
function slowAnswer() {
  const a = {} as { say: (soFar: string) => void; finish: (text: string) => void; fail: (why: string) => void };
  (askZuriStream as jest.Mock).mockImplementationOnce((...args: unknown[]) => {
    const onText = args[3] as (t: string) => void;
    const signal = args[6] as AbortSignal;
    let soFar = '';
    return new Promise((resolve, reject) => {
      a.say = (t) => onText((soFar = t));
      a.finish = resolve;
      a.fail = (why) => reject(new Error(why));
      signal.addEventListener('abort', () => resolve(soFar));
    });
  });
  return a;
}
const now = async (fn: () => void) => {
  await act(async () => fn());
  await settle();
};
const asks = () => (askZuriStream as jest.Mock).mock.calls;
const texts = (i = 0) => store.conversations[i]?.messages.map((m) => m.text);
const App = ({ chat: shown = true }: { chat?: boolean }) => <ConversationsProvider><Peek />{shown && <AskScreen />}</ConversationsProvider>;
/** The app with the chat open. `view.rerender(<App chat={false} />)` is pressing Back. */
const openApp = async (saved: object[] = [], params = {}) => {
  mockParams = params;
  await AsyncStorage.setItem('lexi.conversations.v1', JSON.stringify(saved));
  const view = await render(<App />);
  await settle();
  return view;
};
const photo = (n: number) => ({ uri: `p${n}`, width: 4000, height: 3000, fileName: `IMG_${n}.HEIC` });
const attach = async (row: string) => {
  await press('Attach a photo or file');
  await press(row);
};
const extras = (call: number) => asks()[call][7];

describe('sending', () => {
  it('1. sends nothing when there are only spaces', async () => {
    await open();
    await send('   \n ');
    expect(asks()).toHaveLength(0);
  });
  it('2. asks once when Send is tapped twice', async () => {
    await open();
    await fireEvent.changeText(box(), 'What is a heap');
    const button = screen.getByRole('button', { name: 'Send' });
    await act(async () => {
      button.props.onClick?.({ stopPropagation() {} });
      button.props.onClick?.({ stopPropagation() {} });
    });
    await settle();
    expect(asks()).toHaveLength(1);
    expect(texts()).toHaveLength(2);
  });
  it('3. cuts a huge paste at 4,000 letters and says so', async () => {
    await open();
    await fireEvent.changeText(box(), 'x'.repeat(9000));
    expect(box().props.value).toHaveLength(4000);
    expect(screen.getByText(/longest a question can be/)).toBeTruthy();
  });
  it('4. sends symbols, emoji and code just as typed', async () => {
    const odd = '<script>alert(1)</script> ∫x² 😀 **not bold** "quotes" \\n $5';
    await open();
    await send(odd);
    expect(texts()![0]).toBe(odd);
    expect(asks()[0][0]).toContain(odd);
  });
  it('5. names a chat in one short line, whatever was asked', async () => {
    await open();
    await send(`Solve\n\n  this:\n${'long '.repeat(40)}`);
    expect(store.conversations[0].title).toMatch(/^Solve this: long/);
    expect(store.conversations[0].title.length).toBeLessThanOrEqual(60);
  });
  it('6. keeps half-typed words when a suggestion is tapped', async () => {
    (askZuriStream as jest.Mock).mockImplementationOnce(async (...a) => (a[7].onFollowUps(['What is a max heap?']), 'A tree.'));
    await open();
    await send('What is a heap');
    await fireEvent.changeText(box(), 'And why');
    await press('Ask: What is a max heap?');
    expect(asks()).toHaveLength(2);
    expect(box().props.value).toBe('And why');
  });
  it('7. lets you type, but not send, while Zuri is answering', async () => {
    const a = slowAnswer();
    await open();
    await send('First');
    await fireEvent.changeText(box(), 'Second');
    expect(screen.queryByRole('button', { name: 'Send' })).toBeNull();
    await now(() => a.finish('One.'));
    expect(box().props.value).toBe('Second');
    await press('Send');
    expect(texts()).toEqual(['First', 'One.', 'Second', 'A heap is a **tree**.']);
  });
  it('8. shows Zuri’s own suggestions, and the usual three when there are none', async () => {
    await open();
    await send('What is a heap');
    expect(screen.getByRole('button', { name: 'Ask: Give me an example' })).toBeTruthy();
    (askZuriStream as jest.Mock).mockImplementationOnce(async (...a) => (a[7].onFollowUps(['Show me one']), 'A tree.'));
    await press('Ask: Give me an example');
    expect(screen.getByRole('button', { name: 'Ask: Show me one' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Ask: Give me an example' })).toBeNull();
  });
});

describe('when it fails', () => {
  it('9. says you are offline, with Try again', async () => {
    mockOnline = false;
    (askZuriStream as jest.Mock).mockRejectedValueOnce(new Error('No connection.'));
    await open();
    await send('What is a heap');
    expect(screen.getByText(/You’re offline. No connection./)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
  it('10. offers Sign in when you are signed out', async () => {
    (askZuriStream as jest.Mock).mockRejectedValueOnce(new Error('Please sign in to continue.'));
    await open();
    await send('What is a heap');
    await press('Sign in');
    expect(mockPush).toHaveBeenCalledWith('/onboarding/sign-in');
  });
  it('11. keeps one copy however many times you try again', async () => {
    (askZuriStream as jest.Mock).mockRejectedValue(new Error('Busy.'));
    await open();
    await send('What is a heap');
    for (let i = 0; i < 4; i++) await press('Try again');
    expect(asks()).toHaveLength(5);
    expect(texts()).toEqual(['What is a heap', 'Busy.']);
    expect(store.conversations).toHaveLength(1);
  });
  it('12. can move on after a failure, without telling the AI about it', async () => {
    (askZuriStream as jest.Mock).mockRejectedValueOnce(new Error('Busy.'));
    await open();
    await send('First');
    await send('Second');
    expect(texts()).toEqual(['First', 'Busy.', 'Second', 'A heap is a **tree**.']);
    expect(asks()[1][2]).toEqual([]);
  });
  it('13. treats an empty answer as a failure', async () => {
    (askZuriStream as jest.Mock).mockResolvedValueOnce('  ');
    await open();
    await send('What is a heap');
    expect(screen.getByText(/came back empty/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
  it('14. can be stopped before the first word, and asked again without a copy', async () => {
    slowAnswer();
    await open();
    await send('What is a heap');
    await press('Stop the answer');
    expect(screen.getByText('You stopped this answer.')).toBeTruthy();
    await press('Try again');
    expect(texts()).toEqual(['What is a heap', 'A heap is a **tree**.']);
  });
  it('15. keeps what was written when stopped half-way, even if Stop is spammed', async () => {
    const a = slowAnswer();
    await open();
    await send('What is a heap');
    await now(() => a.say('A heap is'));
    const stop = screen.getByRole('button', { name: 'Stop the answer' });
    await act(async () => {
      for (let i = 0; i < 5; i++) stop.props.onClick?.({ stopPropagation() {} });
    });
    await settle();
    expect(texts()).toEqual(['What is a heap', 'A heap is']);
    expect(store.conversations[0].messages[1].stopped).toBe(true);
  });
});

describe('leaving and coming back', () => {
  it('16. finishes the answer when you go back while Zuri is writing', async () => {
    const a = slowAnswer();
    const view = await openApp();
    await send('What is a heap');
    await now(() => a.say('A heap'));
    await view.rerender(<App chat={false} />);
    expect(texts()).toEqual(['What is a heap']); // safe already
    await now(() => a.finish('A heap is a tree.'));
    expect(texts()).toEqual(['What is a heap', 'A heap is a tree.']);
    expect(store.conversations[0].messages.some((m) => m.pending || m.stopped)).toBe(false);
  });
  it('17. shows the wait, then the answer, when you come back before it is done', async () => {
    const a = slowAnswer();
    const view = await openApp();
    await send('What is a heap');
    await view.rerender(<App chat={false} />);
    mockParams = { conversationId: store.conversations[0].id };
    await view.rerender(<App />);
    await settle();
    expect(screen.getAllByText('What is a heap').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Stop the answer' })).toBeTruthy();
    await now(() => a.finish('A heap is a tree.'));
    expect(screen.getByText(/is a tree/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Stop the answer' })).toBeNull();
  });
  it('18. can stop an answer after leaving and coming back', async () => {
    slowAnswer();
    const view = await openApp();
    await send('What is a heap');
    await view.rerender(<App chat={false} />);
    mockParams = { conversationId: store.conversations[0].id };
    await view.rerender(<App />);
    await settle();
    await press('Stop the answer');
    expect(screen.getByText('You stopped this answer.')).toBeTruthy();
  });
  it('19. keeps the question when the app is closed mid-answer', async () => {
    const half = chat('a', 'What is a heap', { messages: [{ role: 'user', text: 'What is a heap', pending: true }] });
    await open([half], { conversationId: 'a' });
    expect(screen.getByText(/app closed before Zuri finished/)).toBeTruthy();
    await press('Try again');
    expect(texts()).toEqual(['What is a heap', 'A heap is a **tree**.']);
  });
  it('20. puts the answer in its own chat when you start a new one meanwhile', async () => {
    const a = slowAnswer();
    await open();
    await send('First');
    await press('New chat');
    await now(() => a.finish('One.'));
    expect(screen.queryByText('One.')).toBeNull();
    expect(screen.getByText('What are you stuck on?')).toBeTruthy();
    await send('Second');
    expect(store.conversations.map((c) => c.messages.length)).toEqual([2, 2]);
    expect(store.conversations.find((c) => c.title === 'First')!.messages[1].text).toBe('One.');
  });
  it('21. puts the answer in its own chat when you open an old one meanwhile', async () => {
    const a = slowAnswer();
    await open([chat('a', 'Graphs')]);
    await send('First');
    await press('Chat history');
    await press('Graphs');
    await now(() => a.finish('One.'));
    expect(screen.getByText('About Graphs')).toBeTruthy();
    expect(screen.queryByText('One.')).toBeNull();
    expect(store.get('a')!.messages).toHaveLength(2);
  });
  it('22. does not bring back a chat deleted while it was answering', async () => {
    const a = slowAnswer();
    await open();
    await send('First');
    await now(() => store.remove(store.conversations[0].id));
    await now(() => a.finish('One.'));
    expect(store.conversations).toHaveLength(0);
  });
  it('23. does not put an answer in the next account after signing out', async () => {
    slowAnswer();
    const view = await openApp();
    await send('Private question');
    await view.rerender(<App chat={false} />);
    await act(() => resetAllData());
    await settle();
    expect(store.conversations).toHaveLength(0);
  });
  it('24. opens a new chat when the one asked for is gone', async () => {
    await open([], { conversationId: 'deleted' });
    expect(screen.getByText('What are you stuck on?')).toBeTruthy();
    await send('What is a heap');
    expect(store.conversations).toHaveLength(1);
  });
});

describe('words not sent yet', () => {
  const close = async (view: Awaited<ReturnType<typeof openApp>>) => {
    await settle(400);
    await view.unmount();
    closeDrafts();
  };
  it('25. are there after the app is closed', async () => {
    const view = await openApp();
    await fireEvent.changeText(box(), 'Half a question');
    await close(view);
    await openApp();
    expect(box().props.value).toBe('Half a question');
  });
  it('26. do not come back once sent', async () => {
    const view = await openApp();
    await fireEvent.changeText(box(), 'What is a heap');
    await press('Send');
    await close(view);
    await openApp([], {});
    expect(box().props.value).toBe('');
  });
  it('27. belong to the chat they were typed in', async () => {
    await open([chat('a', 'Heaps'), chat('b', 'Graphs')], { conversationId: 'a' });
    await fireEvent.changeText(box(), 'More on heaps');
    await press('Chat history');
    await press('Graphs');
    expect(box().props.value).toBe('');
    await press('Chat history');
    await press('Heaps');
    expect(box().props.value).toBe('More on heaps');
  });
  it('28. are gone for the next account', async () => {
    const view = await openApp();
    await fireEvent.changeText(box(), 'Private');
    await view.unmount();
    await resetAllData();
    await openApp();
    expect(box().props.value).toBe('');
  });
});

describe('history', () => {
  const many = (n: number, over: (i: number) => object = () => ({})) =>
    Array.from({ length: n }, (_, i) => chat(`c${i}`, `Chat ${i}`, { updatedAt: new Date(Date.now() - i * 60000).toISOString(), ...over(i) }));
  it('29. drops the oldest unsaved chat at 200, never a saved one', async () => {
    await open(many(200, (i) => ({ saved: i === 199 })));
    await send('One more');
    expect(store.conversations).toHaveLength(200);
    expect(store.get('c199')).toBeTruthy();
    expect(store.get('c198')).toBeUndefined();
  });
  it('30. opens a very long chat on its latest messages', async () => {
    const messages = Array.from({ length: 300 }, (_, i) => ({ role: i % 2 ? 'zuri' : 'user', text: `Line ${i}` }));
    await open([chat('a', 'Long', { messages })], { conversationId: 'a' });
    expect(screen.getByText('Line 299')).toBeTruthy();
    expect(screen.queryByText('Line 100')).toBeNull();
    await press('Show earlier messages');
    expect(screen.getByText('Line 221')).toBeTruthy();
  });
  it('31. searches for symbols without breaking', async () => {
    await open([chat('a', 'What is f(x) = [a*b]?'), chat('b', 'Graphs')], { history: '1' });
    await fireEvent.changeText(screen.getByLabelText('Search your chats'), 'f(x) = [');
    expect(screen.getByRole('button', { name: 'What is f(x) = [a*b]?' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Graphs' })).toBeNull();
    await fireEvent.changeText(screen.getByLabelText('Search your chats'), 'zzz');
    expect(screen.getByText('Nothing matches that.')).toBeTruthy();
  });
  it('32. goes to a new chat when the one on screen is deleted', async () => {
    await open([chat('a', 'Heaps')], { conversationId: 'a' });
    await press('Chat history');
    await press('More for Heaps');
    await press('Delete');
    await press('Yes, delete');
    expect(screen.queryByText('About Heaps')).toBeNull();
    expect(screen.getByText('What are you stuck on?')).toBeTruthy();
  });
});

describe('photos and files', () => {
  it('33. sends a photo without any words', async () => {
    mockPicker.gallery.mockResolvedValue({ assets: [photo(1)] });
    await open();
    await attach('Choose photos');
    await press('Send');
    expect(texts()![0]).toBe('Explain this photo');
    expect(extras(0).files).toEqual([{ name: 'IMG_1.jpg', mime_type: 'image/jpeg', data: 'p1' }]);
    expect(screen.getByLabelText('Attached: IMG_1.jpg')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Remove IMG_1.jpg' })).toBeNull(); // the box is empty again
  });
  it('34. stops at three, and one can be taken off', async () => {
    mockPicker.gallery.mockResolvedValue({ assets: [photo(1), photo(2), photo(3), photo(4)] });
    await open();
    await attach('Choose photos');
    await press('Attach a photo or file');
    expect(screen.getByText(/attach up to 3/)).toBeTruthy();
    await press('Remove IMG_2.jpg');
    await send('Compare');
    expect(extras(0).files.map((f: { name: string }) => f.name)).toEqual(['IMG_1.jpg', 'IMG_3.jpg']);
  });
  it('35. carries on when you back out of the camera, and says why when it is not allowed', async () => {
    mockPicker.camera.mockResolvedValue({ canceled: true });
    await open();
    await fireEvent.changeText(box(), 'My words');
    await attach('Take a photo');
    expect(box().props.value).toBe('My words');
    mockPicker.allowed = false;
    await attach('Take a photo');
    expect(screen.getByText(/can’t use the camera/)).toBeTruthy();
  });
  it('36. turns down a file that is empty or too big before sending', async () => {
    await open();
    mockPicker.file.mockResolvedValue({ assets: [{ uri: 'f', name: 'book.pdf', mimeType: 'application/pdf', size: 9e6 }] });
    await attach('Choose a file, PDF, Word or text');
    expect(screen.getByText(/book.pdf is over 6 MB/)).toBeTruthy();
    mockPicker.file.mockResolvedValue({ assets: [{ uri: 'f', name: 'blank.txt', mimeType: 'text/plain', size: 0 }] });
    await attach('Choose a file, PDF, Word or text');
    expect(screen.getByText('blank.txt is empty.')).toBeTruthy();
  });
  it('37. sends the photo again with a follow-up and with Try again', async () => {
    mockPicker.gallery.mockResolvedValue({ assets: [photo(1)] });
    (askZuriStream as jest.Mock).mockRejectedValueOnce(new Error('Busy.'));
    await open();
    await attach('Choose photos');
    await send('Solve it');
    await press('Try again');
    expect(extras(1).files).toHaveLength(1);
    await send('Why?');
    expect(extras(2).files).toHaveLength(1);
    expect(store.conversations[0].messages.filter((m) => m.files)).toHaveLength(1);
  });
  it('38. explains when the file is no longer on the phone', async () => {
    mockPicker.gallery.mockResolvedValue({ assets: [photo(1)] });
    await open();
    await attach('Choose photos');
    mockLost.add('p1');
    await send('Solve it');
    expect(screen.getByText(/isn’t on this phone any more/)).toBeTruthy();
    expect(asks()).toHaveLength(0);
  });
});

describe('speaking', () => {
  it('39. does not put late words back in the box after sending', async () => {
    await open();
    await press('Speak instead of typing');
    await act(async () => mockHear.onResult('what is a heap', false));
    await press('Send');
    expect(mockRec.abort).toHaveBeenCalled();
    expect(box().props.value).toBe('');
    expect(texts()![0]).toBe('what is a heap');
  });
  it('40. does not take the microphone from a lecture recording', async () => {
    mockBusy = true;
    await open();
    await press('Speak instead of typing');
    expect(screen.getByText(/Finish your lecture recording first/)).toBeTruthy();
    expect(mockRec.start).not.toHaveBeenCalled();
  });
  it('41. stops after three pauses with nothing said', async () => {
    await open();
    await press('Speak instead of typing');
    for (let i = 0; i < 3; i++) await now(() => mockHear.onEnd());
    expect(screen.getByRole('button', { name: 'Speak instead of typing' })).toBeTruthy();
  });
});
