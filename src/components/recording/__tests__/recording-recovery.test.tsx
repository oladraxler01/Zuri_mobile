/** The phone closed Zuri in the middle of a lecture: the next launch saves what there was. */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import { RecordingRecovery } from '@/components/recording/recording-recovery';
import { freshLaunch, saveDraft } from '@/services/recording/draft';
import { askFirst } from '@/services/ask-first';

const mockSave = jest.fn(async (_: unknown) => 'lec_9');
let mockFiles: string[] = [];
let mockSeconds: number | undefined;
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-file-system', () => ({
  Paths: {},
  File: class {
    exists: boolean;
    size = 10;
    constructor(uri: string) {
      this.exists = mockFiles.includes(uri);
    }
  },
}));
jest.mock('@/services/recording/finish-audio', () => ({ finishAudio: async (uri: string) => ({ uri: uri.replace('.aac', '.m4a'), seconds: mockSeconds }) }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ loaded: true, saveRecording: mockSave }) }));
jest.mock('@/services/ask-first', () => ({ askFirst: jest.fn() }));

const launch = async () => {
  freshLaunch();
  await render(<RecordingRecovery />);
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
};
const course = { courseId: 'c1', courseCode: 'CSC 301', courseTitle: 'Algorithms' };

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockFiles = [];
  mockSeconds = undefined;
});

it('does nothing after a normal lecture', async () => {
  await launch();
  expect(mockSave).not.toHaveBeenCalled();
  expect(askFirst).not.toHaveBeenCalled();
});

it('saves a locked recording that was cut off, and says how much there is', async () => {
  mockFiles = ['file:///a.aac'];
  mockSeconds = 4320;
  await saveDraft({ ...course, uri: 'file:///a.aac' });
  await launch();
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ ...course, recordingUri: 'file:///a.m4a', durationSeconds: 4320 }));
  expect(askFirst).toHaveBeenCalledWith('Your recording is safe', expect.stringContaining('CSC 301'), expect.anything());
  await launch();
  expect(mockSave).toHaveBeenCalledTimes(1);
});

it('saves the live text and the audio that was complete', async () => {
  mockFiles = ['file:///1.wav'];
  const segments = [{ start: 0, end: 5, text: 'Today: sorting' }];
  await saveDraft({ ...course, live: { segments, parts: [{ uri: 'file:///1.wav', start: 0 }, { uri: 'file:///2.wav', start: 60 }], seconds: 90 } });
  await launch();
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ liveTranscript: segments, recordingUri: 'file:///1.wav', partStarts: [0], durationSeconds: 90 }));
});

it('is honest when the file cannot be played', async () => {
  mockFiles = ['file:///a.m4a'];
  await saveDraft({ ...course, uri: 'file:///a.m4a' });
  await launch();
  expect(mockSave).not.toHaveBeenCalled();
  expect(askFirst).toHaveBeenCalledWith('A recording was lost', expect.any(String));
});

it('saves the first lecture even when the student records again straight away', async () => {
  mockFiles = ['file:///a.aac', 'file:///b.aac'];
  mockSeconds = 600;
  await saveDraft({ ...course, uri: 'file:///a.aac' });
  freshLaunch();
  await saveDraft({ ...course, uri: 'file:///b.aac' });
  await render(<RecordingRecovery />);
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ recordingUri: 'file:///a.m4a' }));
  // The one being made now is still written down.
  expect(await AsyncStorage.getItem('lexi.recording.draft.v1')).toContain('b.aac');
});

it('leaves a lecture alone that was already saved', async () => {
  await saveDraft({ ...course, uri: 'file:///moved.aac', seconds: 60 });
  await launch();
  expect(mockSave).not.toHaveBeenCalled();
  expect(askFirst).not.toHaveBeenCalled();
});
