/** The class reminders and the companion each replace only their own notifications. */
const mockScheduled = new Map<string, any>();
jest.mock('expo-notifications', () => ({
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: async () => ({ granted: true }),
  setNotificationChannelAsync: jest.fn(async () => null),
  deleteNotificationChannelAsync: jest.fn(async () => {}),
  getAllScheduledNotificationsAsync: async () => [...mockScheduled.keys()].map((identifier) => ({ identifier })),
  cancelScheduledNotificationAsync: async (id: string) => void mockScheduled.delete(id),
  scheduleNotificationAsync: async (n: any) => void mockScheduled.set(n.identifier, n),
  SchedulableTriggerInputTypes: { WEEKLY: 'weekly', DATE: 'date' },
  AndroidNotificationPriority: { MAX: 'max' },
  AndroidImportance: {},
  AndroidNotificationVisibility: {},
}));
jest.mock('@/services/notification-api', () => ({ registerThisDevice: jest.fn() }));

import { syncCompanionNotes, syncLectureReminders } from '@/services/notifications';

const slot: any = { id: 's1', courseId: 'c', courseCode: 'CSC 301', day: 'Mon', startTime: '09:00 AM', endTime: '10:00 AM', venue: '' };
const note = (id: string, inMs: number): any => ({ id, at: new Date(Date.now() + inMs), title: 't', body: 'b', href: '/companion', channel: 'friendly' });
const reminders = (enabled: boolean) => syncLectureReminders({ enabled, leadMinutes: 15, timetable: [slot], courses: [] });

it('keeps the other’s notifications, replaces its own and drops ones already past', async () => {
  await reminders(true);
  expect(await syncCompanionNotes([note('zuri-a', 60_000), note('zuri-past', -1)])).toBe(1);
  expect([...mockScheduled.keys()].sort()).toEqual(['lecture-now-s1', 'lecture-s1', 'zuri-a']);
  expect(mockScheduled.get('zuri-a').content.data).toEqual({ href: '/companion' });
  await syncCompanionNotes([note('zuri-b', 60_000)]);
  await reminders(false);
  expect([...mockScheduled.keys()]).toEqual(['zuri-b']);
  await syncCompanionNotes([]);
  expect(mockScheduled.size).toBe(0);
});
