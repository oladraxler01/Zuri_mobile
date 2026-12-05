import React from 'react';
import { act, render, screen } from '@testing-library/react-native';
import { AppState } from 'react-native';

const mockNetwork = { isOnline: true };
const mockSummary = { pending: 0, failing: false };
let mockNotify: () => void = () => {};

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View },
    Easing: { out: (f: unknown) => f, cubic: (t: number) => t },
    useSharedValue: (value: number) => ({ value }),
    useAnimatedStyle: (fn: () => object) => fn(),
    withTiming: (value: number) => value,
  };
});
jest.mock('@/context/network-context', () => ({ useNetwork: () => mockNetwork }));
jest.mock('@/services/phase3/status', () => ({
  syncSummary: () => ({ ...mockSummary }),
  onSyncStatusChange: (fn: () => void) => {
    mockNotify = fn;
    return () => {};
  },
}));

import { SAVED_TEXT, SAVING_TEXT, SHOW_AFTER_MS, SyncBanner } from '@/components/states/sync-banner';
import { AreaSync, type EngineDeps } from '@/services/phase3/engine';

async function setPending(n: number) {
  mockSummary.pending = n;
  await act(async () => mockNotify());
}
async function wait(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  jest.useFakeTimers();
  mockNetwork.isOnline = true;
  mockSummary.pending = 0;
});
afterEach(() => jest.useRealTimers());

test('a save that finishes quickly never shows a banner', async () => {
  await render(<SyncBanner />);
  await setPending(2);
  await wait(SHOW_AFTER_MS - 1000);
  await setPending(0);
  await wait(SHOW_AFTER_MS);
  expect(screen.queryByText(SAVING_TEXT)).toBeNull();
  expect(screen.queryByText(SAVED_TEXT)).toBeNull();
});

test('changes still waiting after a few seconds show "Saving…", then "All changes saved"', async () => {
  await render(<SyncBanner />);
  await setPending(1);
  await wait(SHOW_AFTER_MS + 10);
  expect(screen.getByText(SAVING_TEXT)).toBeTruthy();
  await setPending(0);
  expect(screen.getByText(SAVED_TEXT)).toBeTruthy();
});

test('offline is left to the offline banner, and nothing asks the student to act', async () => {
  mockNetwork.isOnline = false;
  await render(<SyncBanner />);
  await setPending(3);
  await wait(SHOW_AFTER_MS * 3);
  expect(screen.queryByText(SAVING_TEXT)).toBeNull();
  expect(SAVING_TEXT + SAVED_TEXT).not.toMatch(/tap|open|sync now|please/i);
});

test('coming back to the front starts a sync straight away', () => {
  let onChange: ((s: string) => void) | undefined;
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
    onChange = fn;
    return { remove: () => {} };
  }) as any);
  const deps: EngineDeps = {
    userId: () => undefined,
    owner: async () => null,
    claim: async () => {},
    getItem: async () => null,
    setItem: async () => {},
    removeKeys: async () => {},
  };
  const area = new AreaSync('planner', deps);
  const schedule = jest.spyOn(area, 'schedule').mockImplementation(() => {});
  const off = area.listen();
  onChange?.('active');
  expect(schedule).toHaveBeenCalledWith(0);
  off();
});
