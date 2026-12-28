/** The worker that sends recordings to Zuri, and what the lecture screen says about it. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { RecordingSync, RecordingSyncRow } from '@/components/recording-sync';
import { ApiError } from '@/services/api-client';
import { backUpRecording } from '@/services/recording-backup';
import type { Lecture } from '@/types/lecture';

let mockFlag = true;
let mockNet = { isOnline: true, isMetered: false };
let mockPrefs: Record<string, unknown> = {};
let mockOwner = 'u1';
let mockLectures: Lecture[] = [];
const mockUpdate = jest.fn((id: string, patch: Partial<Lecture>) => {
  mockLectures = mockLectures.map((l) => (l.id === id ? { ...l, ...patch } : l));
});
const mockDrop = jest.fn();

jest.mock('react-native-keyboard-controller', () => ({ KeyboardAwareScrollView: 'ScrollView' }));
jest.mock('@/services/feature-flags', () => ({ useFlag: () => mockFlag }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => mockNet }));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/context/academic-context', () => ({ useAcademic: () => ({ state: { preferences: mockPrefs } }) }));
jest.mock('@/context/lectures-context', () => ({
  useLectures: () => ({ lectures: mockLectures, loaded: true, updateLecture: mockUpdate, dropLocalAudio: mockDrop }),
}));
jest.mock('@/utils/account-owner', () => ({ localDataOwner: async () => mockOwner }));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), currentUser: () => ({ id: 'u1' }) }));
jest.mock('@/services/recording-backup', () => ({
  backUpRecording: jest.fn(),
  flushRemovals: jest.fn().mockResolvedValue(undefined),
  backupFailure: (e: any) => (e.status === 403 ? 'refused' : 'retry'),
}));
const send = backUpRecording as jest.Mock;

const lec = (id: string, over: Partial<Lecture> = {}): Lecture =>
  ({
    id,
    courseCode: 'CSC 301',
    courseTitle: '',
    createdAt: '2026-12-01T10:00:00Z',
    durationSeconds: 60,
    audioUri: `${id}.m4a`,
    status: 'ready',
    ...over,
  }) as Lecture;

const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));
const sent = () => send.mock.calls.map((c) => c[0].id);

beforeEach(() => {
  mockFlag = true;
  mockNet = { isOnline: true, isMetered: false };
  mockPrefs = { uploadOnWifiOnly: true, keepAudio: true };
  mockOwner = 'u1';
  mockLectures = [
    lec('new'),
    lec('class', { classSessionId: 'cs1' }),
    lec('done', { backup: { state: 'synced', id: 'pr_0' } }),
    lec('text', { audioUri: undefined }),
    lec('old'),
  ];
  send.mockReset().mockImplementation(async (l: Lecture) => ({ id: `pr_${l.id}`, until: '2099-01-18T00:00:00Z' }));
  mockUpdate.mockClear();
  mockDrop.mockClear();
});

it('uploads what is already on the phone, oldest first, and marks it synced', async () => {
  await render(<RecordingSync />);
  const again = await render(<RecordingSync />);
  await settle();
  await again.rerender(<RecordingSync />);
  await settle();
  expect(new Set(sent())).toEqual(new Set(['old', 'new']));
  expect(sent()[0]).toBe('old');
  expect(mockLectures.find((l) => l.id === 'old')?.backup).toEqual({ state: 'synced', id: 'pr_old', until: '2099-01-18T00:00:00Z' });
  expect(mockDrop).not.toHaveBeenCalled();
});

it.each([
  ['the flag is off', () => (mockFlag = false)],
  ['offline', () => (mockNet = { isOnline: false, isMetered: false })],
  ['on mobile data', () => (mockNet = { isOnline: true, isMetered: true })],
  ['the data belongs to another account', () => (mockOwner = 'u2')],
])('sends nothing when %s', async (_why, set) => {
  set();
  await render(<RecordingSync />);
  await settle();
  expect(send).not.toHaveBeenCalled();
});

it('uses mobile data for the one recording the student asks for', async () => {
  mockNet = { isOnline: true, isMetered: true };
  mockLectures = [lec('new'), lec('old')];
  await render(
    <>
      <RecordingSync />
      <RecordingSyncRow lecture={mockLectures[0]} />
    </>,
  );
  expect(screen.getByText('Recording not synced yet. It uploads on Wi-Fi.')).toBeTruthy();
  await fireEvent.press(screen.getByText('Use mobile data'));
  await settle();
  expect(sent()).toEqual(['new']);
});

it('keeps the phone’s copy until the upload is confirmed, even with "keep audio" off', async () => {
  mockPrefs = { keepAudio: false };
  mockLectures = [lec('a')];
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  send.mockRejectedValueOnce(new ApiError('network', 'lost'));
  const r = await render(<RecordingSync />);
  await settle();
  expect(mockDrop).not.toHaveBeenCalled();
  mockNet = { isOnline: true, isMetered: true };
  mockPrefs = { keepAudio: false, uploadOnWifiOnly: false };
  await r.rerender(<RecordingSync />);
  await settle();
  expect(mockDrop).toHaveBeenCalledWith('a');
});

it('says why a recording was refused and does not keep trying', async () => {
  mockLectures = [lec('a')];
  send.mockRejectedValue(new ApiError('server', 'Your institution does not allow lecture recording.', { status: 403 }));
  const r = await render(<RecordingSync />);
  await settle();
  await r.rerender(<RecordingSyncRow lecture={mockLectures[0]} />);
  expect(sent()).toEqual(['a']);
  expect(screen.getByText('Not synced. Your institution does not allow lecture recording.')).toBeTruthy();
});
