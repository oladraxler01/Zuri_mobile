/** Class reminders come from the server only on phones it can reach; the rest keep their own. */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { ReminderSync } from '@/components/reminder-sync';
import { apiRequest, saveSession } from '@/services/api-client';
import { registerThisDevice, unregisterThisDevice } from '@/services/notification-api';
import { syncLectureReminders } from '@/services/notifications';

let mockFlag = true;
const mockAcademic = { state: { preferences: { lectureReminders: true, reminderLeadMinutes: 15 }, timetable: [], courses: [] }, hydrated: true };
const mockPlanner = { assessments: [], hydrated: true };
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ role: 'student' }) }));
jest.mock('@/context/academic-context', () => ({ useAcademic: () => mockAcademic }));
jest.mock('@/context/planner-context', () => ({ usePlanner: () => mockPlanner }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ lectures: [], loaded: false }) }));
jest.mock('@/context/progress-context', () => ({ useProgress: () => ({ events: [], loaded: false }) }));
jest.mock('@/services/companion', () => ({ loadCompanion: jest.fn(), useCompanion: () => null }));
jest.mock('@/services/academic-api', () => ({ saveAcademicProfile: jest.fn(async () => undefined) }));
jest.mock('@/services/feature-flags', () => ({ useFlag: () => mockFlag }));
jest.mock('@/services/notifications', () => ({ notificationsSupported: true, syncLectureReminders: jest.fn(async () => 0), syncCompanionNotes: jest.fn(async () => 0) }));
jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  getDevicePushTokenAsync: jest.fn(),
}));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn(async () => ({})) }));

const token = Notifications.getDevicePushTokenAsync as jest.Mock;
const sync = syncLectureReminders as jest.Mock;
const phoneRemindersOn = async () => {
  await act(async () => {
    jest.advanceTimersByTime(1000);
  });
  return sync.mock.calls.at(-1)![0].enabled as boolean;
};
const register = () => act(async () => { await registerThisDevice(); });

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await unregisterThisDevice();
  await AsyncStorage.clear();
  mockFlag = true;
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValue({ granted: true });
  (apiRequest as jest.Mock).mockResolvedValue({});
  token.mockResolvedValue({ data: 'tok' });
  await saveSession({ access_token: 'a', refresh_token: 'r', expires_at: new Date(Date.now() + 3600_000).toISOString(), user: { id: 'u1', email: 'a@b.c', role: 'student' } });
});
afterEach(() => jest.useRealTimers());

it('a registered phone leaves class reminders to the server', async () => {
  await render(<ReminderSync />);
  await register();
  expect(await phoneRemindersOn()).toBe(false);
});

it('a phone that can’t get a push token keeps its own reminders', async () => {
  token.mockRejectedValue(new Error('no FCM in this build'));
  await render(<ReminderSync />);
  await register();
  expect(await phoneRemindersOn()).toBe(true);
});

it('a phone the server refused to register keeps its own reminders', async () => {
  (apiRequest as jest.Mock).mockRejectedValue(new Error('down'));
  await render(<ReminderSync />);
  await register();
  expect(await phoneRemindersOn()).toBe(true);
});

it('a phone registered earlier stays with the server while offline, so nothing comes twice', async () => {
  await register();
  token.mockRejectedValue(new Error('offline'));
  await render(<ReminderSync />);
  await register();
  expect(await phoneRemindersOn()).toBe(false);
});

it('signing out hands reminders back to the phone', async () => {
  await render(<ReminderSync />);
  await register();
  expect(await phoneRemindersOn()).toBe(false);
  await act(async () => { await unregisterThisDevice(); });
  expect(await phoneRemindersOn()).toBe(true);
});

it('with the flag off, the phone always does its own', async () => {
  mockFlag = false;
  await render(<ReminderSync />);
  await register();
  expect(await phoneRemindersOn()).toBe(true);
});
