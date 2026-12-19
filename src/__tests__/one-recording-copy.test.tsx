/** A recording kept on Zuri by RecordingSync is not uploaded a second time as a study file. */
import React, { useEffect } from 'react';
import { act, render } from '@testing-library/react-native';
import { LecturesProvider, useLectures } from '@/context/lectures-context';
import { processLecture } from '@/services/lecture-api';
import type { Lecture } from '@/types/lecture';

let mockFlag = true;
const mockSaved: { value: string | null } = { value: null };
jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(async (k: string) => (k === 'lexi.lectures.v1' ? mockSaved.value : null)),
  setItem: jest.fn(async () => {}),
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('expo-file-system', () => ({ File: jest.fn(() => ({ exists: false })), Directory: jest.fn(() => ({ exists: true })), Paths: {} }));
jest.mock('@/services/feature-flags', () => ({ isOn: () => mockFlag, loadFlags: async () => ({}) }));
jest.mock('@/services/recording-backup', () => ({ clearRemovals: jest.fn(), queueRemoval: jest.fn(), currentUri: (u: string) => u }));
jest.mock('@/services/lecture-api', () => ({ ...jest.requireActual('@/services/api-client'), processLecture: jest.fn(), processTranscript: jest.fn() }));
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
  mockFlag = true;
  (processLecture as jest.Mock).mockReset().mockReturnValue(new Promise(() => {}));
});

const record = () =>
  act(async () => void (await api.saveRecording({ courseCode: 'CSC 301', courseTitle: '', durationSeconds: 60, recordingUri: 'file:///tmp/a.m4a' })));

it('sends no study file, keeps the audio and says why there are no notes', async () => {
  await start();
  await record();
  await settle();
  expect(processLecture).not.toHaveBeenCalled();
  expect(api.lectures[0]).toMatchObject({ status: 'failed', audioUri: 'file:///tmp/a.m4a' });
  expect(api.lectures[0].error).toMatch(/transcribe/);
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
