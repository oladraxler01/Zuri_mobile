/** Recording with the phone locked: what the student is told, the notification's Stop, and interruptions. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import LectureRecordingScreen from '@/app/lecture-recording';
import { prepareRecorder } from '@/services/recording/background';

let mockPreferences: Record<string, unknown> = {};
let mockCanGoLive = false;
let mockRecording = true;
let mockListener: (s: Record<string, unknown>) => void = () => {};
const mockSave = jest.fn(async (_: Record<string, unknown>) => 'lec_1');
const mockKeepAwake = jest.fn(async () => {});
const mockLiveStart = jest.fn(async () => true);
const mockRecorder = {
  record: jest.fn(),
  pause: jest.fn(),
  stop: jest.fn(async () => {}),
  uri: 'file:///rec.m4a',
  getStatus: () => ({ durationMillis: 7_200_000, isRecording: mockRecording }),
};

jest.mock('expo-router', () => {
  const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
  const navigation = { dispatch: jest.fn() };
  const params = {};
  return { router, useRouter: () => router, useNavigation: () => navigation, usePreventRemove: () => {}, useLocalSearchParams: () => params };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-file-system', () => ({ File: jest.fn() }));
jest.mock('expo-keep-awake', () => ({ activateKeepAwakeAsync: () => mockKeepAwake(), deactivateKeepAwake: jest.fn(async () => {}) }));
jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: { ios: {}, android: {} } },
  useAudioRecorder: (_: unknown, listener: typeof mockListener) => {
    mockListener = listener;
    return mockRecorder;
  },
  useAudioRecorderState: () => ({ durationMillis: 5000, metering: -30, isRecording: mockRecording }),
  getRecordingPermissionsAsync: async () => ({ granted: true }),
  requestRecordingPermissionsAsync: async () => ({ granted: true }),
}));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  const same = (v: unknown) => v;
  return {
    __esModule: true,
    default: { View },
    useSharedValue: (value: unknown) => ({ value }),
    useAnimatedStyle: () => ({}),
    withRepeat: same,
    withTiming: same,
    Easing: { inOut: same, quad: 0, ease: 0 },
  };
});
jest.mock('@/services/recording/background', () => ({ prepareRecorder: jest.fn(async () => true), releaseMicrophone: jest.fn(async () => {}) }));
jest.mock('@/services/companion', () => ({ noteRecordingStarted: jest.fn() }));
jest.mock('@/hooks/use-zuri-fonts', () => ({ useZuriFonts: () => [true] }));
jest.mock('@/hooks/use-live-transcript', () => {
  const live = { segments: [], interim: '', warning: '', missedSeconds: 0, level: 0, start: () => mockLiveStart(), stop: jest.fn(), elapsed: () => 0 };
  return { liveTranscriptionAvailable: () => mockCanGoLive, useLiveTranscript: () => live };
});
jest.mock('@/context/academic-context', () => ({ useAcademic: () => ({ state: { preferences: mockPreferences, courses: [], timetable: [] } }) }));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ role: 'student' }) }));
jest.mock('@/context/lecturer-context', () => ({ useLecturer: () => ({ courses: [], classes: [] }) }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ saveRecording: mockSave }) }));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockPreferences = {};
  mockCanGoLive = false;
  mockRecording = true;
  (prepareRecorder as jest.Mock).mockResolvedValue(true);
});
afterEach(() => jest.useRealTimers());

const wait = (ms = 0) => act(async () => void (await jest.advanceTimersByTimeAsync(ms)));
const open = async () => {
  await render(<LectureRecordingScreen />);
  await wait();
  await fireEvent.press(screen.getByLabelText(/start recording/i));
  await wait();
};

const finish = async () => {
  await fireEvent.press(screen.getByLabelText('Finish recording'));
  await wait(500);
  await fireEvent.press(screen.getByText('Finish and make notes'));
  await wait(500);
};

it('says the phone can be locked, and lets the screen sleep', async () => {
  await open();
  expect(mockRecorder.record).toHaveBeenCalledTimes(1);
  expect(screen.getByText(/You can lock your phone/)).toBeTruthy();
  expect(mockKeepAwake).not.toHaveBeenCalled();
});

it('keeps the screen on, and says so, when this build cannot record locked', async () => {
  (prepareRecorder as jest.Mock).mockResolvedValue(false);
  await open();
  expect(screen.queryByText(/You can lock your phone/)).toBeNull();
  expect(screen.getByText(/Keep Zuri open while it records/)).toBeTruthy();
  expect(mockKeepAwake).toHaveBeenCalled();
});

it('uses live text unless the student chose to record with the phone locked', async () => {
  mockCanGoLive = true;
  await open();
  expect(mockLiveStart).toHaveBeenCalledTimes(1);
  expect(prepareRecorder).not.toHaveBeenCalled();
});

it('never runs live text next to the recorder', async () => {
  mockCanGoLive = true;
  mockPreferences = { recordLocked: true };
  await open();
  expect(prepareRecorder).toHaveBeenCalledTimes(1);
  expect(mockLiveStart).not.toHaveBeenCalled();
});

it('keeps the recording when it is stopped from the notification', async () => {
  await open();
  await wait(60_000);
  await act(async () => mockListener({ isFinished: true, hasError: false, url: 'file:///from-notification.m4a' }));
  await wait(500);
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ recordingUri: 'file:///from-notification.m4a' }));
  expect(Math.round(mockSave.mock.calls[0][0].durationSeconds as number)).toBe(60);
});

it('saves the whole length after two locked hours', async () => {
  await open();
  await finish();
  expect(mockSave).toHaveBeenCalledTimes(1);
  expect(mockSave).toHaveBeenCalledWith(expect.objectContaining({ recordingUri: 'file:///rec.m4a', durationSeconds: 7200 }));
});

it('says so when a call stopped the microphone, and records again on Resume', async () => {
  mockRecording = false;
  await open();
  await wait(2000);
  expect(screen.getByText(/A call or another app stopped the microphone/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Resume recording'));
  expect(mockRecorder.record).toHaveBeenCalledTimes(2);
  expect(mockRecorder.pause).not.toHaveBeenCalled();
});
