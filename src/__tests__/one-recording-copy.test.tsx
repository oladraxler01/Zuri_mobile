/** A recording kept on Zuri by RecordingSync is not uploaded a second time as a study file. */
import React, { useEffect } from 'react';
import { act, render } from '@testing-library/react-native';
import { LecturesProvider, useLectures } from '@/context/lectures-context';
import { processLecture, processTranscript } from '@/services/lecture-api';
import { recordingTranscript } from '@/services/recording-transcript';
import type { Lecture } from '@/types/lecture';
import { emptyDisk } from './helpers/files';

let mockFlag = true;
const mockSaved: { value: string | null } = { value: null };
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => (k === 'lexi.lectures.v1' ? mockSaved.value : null)),
  setItem: jest.fn(async () => {}),
  removeItem: jest.fn(async () => {}),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), currentUser: () => ({ id: 'me' }) }));
jest.mock('@/services/feature-flags', () => ({ isOn: () => mockFlag, askFlag: async () => mockFlag, loadFlags: async () => ({}) }));
jest.mock('@/services/recording-backup', () => ({ clearRemovals: jest.fn(), queueRemoval: jest.fn(), currentUri: (u: string) => u }));
jest.mock('@/services/lecture-api', () => ({ ...jest.requireActual('@/services/api-client'), processLecture: jest.fn(), processTranscript: jest.fn() }));
jest.mock('@/services/recording-transcript', () => ({ recordingTranscript: jest.fn() }));
jest.mock('@/services/class-sessions-api', () => ({ deleteClassSession: jest.fn() }));
jest.mock('@/services/notifications', () => ({ notifyLectureReady: jest.fn() }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('@/context/academic-context', () => ({ useAcademic: () => ({ state: { preferences: {}, courses: [] } }) }));

let api: ReturnType<typeof useLectures>;
const Probe = () => {
  const value = useLectures();
  useEffect(() => {
    api = value;
  });
  return null;
};
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

async function start(saved: Partial<Lecture>[] = []) {
  mockSaved.value = JSON.stringify(saved);
  await render(
    <LecturesProvider>
      <Probe />
    </LecturesProvider>,
  );
  await settle();
}

beforeEach(() => {
  emptyDisk();
  mockFlag = true;
  (processLecture as jest.Mock).mockReset().mockReturnValue(new Promise(() => {}));
  (processTranscript as jest.Mock).mockReset().mockResolvedValue({ notesPending: false });
  (recordingTranscript as jest.Mock).mockReset();
});

const record = () =>
  act(async () => void (await api.saveRecording({ courseCode: 'CSC 301', courseTitle: '', durationSeconds: 60, recordingUri: 'file:///tmp/a.m4a' })));

it('sends no study file, keeps the audio and waits until the recording is on Zuri', async () => {
  await start();
  await record();
  await settle();
  expect(processLecture).not.toHaveBeenCalled();
  expect(recordingTranscript).not.toHaveBeenCalled();
  expect(api.lectures[0]).toMatchObject({ status: 'waiting', audioUri: 'file:///tmp/a.m4a' });
});

describe('once the recording is on Zuri', () => {
  const segments = [{ start: 1, end: 4, text: 'Merge sort splits the list in two.' }];
  const synced = async (backup: Lecture['backup'] = { state: 'synced', id: 'pr_1' } as Lecture['backup']) => {
    await start();
    await record();
    await settle();
    await act(async () => api.updateLecture(api.lectures[0].id, { backup }));
    await settle();
  };

  it('asks for the transcript and makes notes from it', async () => {
    (recordingTranscript as jest.Mock).mockResolvedValue({ status: 'ready', segments });
    await synced();
    expect(recordingTranscript).toHaveBeenCalledTimes(1);
    expect(recordingTranscript).toHaveBeenCalledWith(api.lectures[0].id, true);
    expect(processTranscript).toHaveBeenCalledTimes(1);
    expect(processLecture).not.toHaveBeenCalled();
    expect(api.lectures[0]).toMatchObject({ status: 'ready', liveTranscript: segments, transcribedByZuri: true });
  });

  it('looks again, without asking again, until the transcript is there', async () => {
    const timer = jest.spyOn(globalThis, 'setTimeout');
    (recordingTranscript as jest.Mock).mockResolvedValueOnce({ status: 'processing' }).mockResolvedValue({ status: 'ready', segments });
    await synced();
    expect(api.lectures[0].status).toBe('processing');
    const again = timer.mock.calls.filter((c) => c[1] === 30_000);
    timer.mockRestore();
    expect(again).toHaveLength(1);
    await act(async () => (again[0][0] as () => void)());
    await settle();
    expect((recordingTranscript as jest.Mock).mock.calls.map((c) => c[1])).toEqual([true, false]);
    expect(api.lectures[0].status).toBe('ready');
  });

  it('says why when there is no transcript, and keeps the audio', async () => {
    (recordingTranscript as jest.Mock).mockResolvedValue({ status: 'failed', error: 'No speech was heard in this recording.' });
    await synced();
    expect(processTranscript).not.toHaveBeenCalled();
    expect(api.lectures[0]).toMatchObject({ status: 'failed', error: 'No speech was heard in this recording.', audioUri: 'file:///tmp/a.m4a' });
  });

  it('says why when Zuri refused the recording', async () => {
    await synced({ state: 'refused', error: 'This recording is too long.' } as Lecture['backup']);
    expect(recordingTranscript).not.toHaveBeenCalled();
    expect(api.lectures[0]).toMatchObject({ status: 'failed', error: 'This recording is too long.' });
  });
});

it('works as before for accounts whose recordings are not kept on Zuri', async () => {
  mockFlag = false;
  await start();
  await record();
  await settle();
  expect(processLecture).toHaveBeenCalledTimes(1);
});

it('keeps following a study file that was already sent', async () => {
  await start([
    {
      id: 'l1',
      courseCode: 'CSC 301',
      audioUri: 'a.m4a',
      uploaded: true,
      serverId: 'm1',
      status: 'processing',
      durationSeconds: 60,
      createdAt: '2026-12-01T10:00:00Z',
    },
  ]);
  expect(processLecture).toHaveBeenCalledTimes(1);
});
