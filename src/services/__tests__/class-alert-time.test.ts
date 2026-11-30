jest.mock('expo-notifications', () => ({ setNotificationHandler: jest.fn() }));
jest.mock('@/services/notification-api', () => ({ registerThisDevice: jest.fn() }));

import { weeklyAt } from '@/services/notifications';

const slot = (day: any, startTime: string) => ({ id: 's', courseId: 'c', courseCode: 'CSC 101', day, startTime, endTime: '10:00 AM', venue: 'LT1' });

describe('weeklyAt (expo weekday: 1 = Sunday)', () => {
  it('15 minutes before a Monday 9 AM class', () => {
    expect(weeklyAt(slot('Mon', '09:00 AM'), 15)).toEqual({ weekday: 2, hour: 8, minute: 45 });
  });
  it('at the start time', () => {
    expect(weeklyAt(slot('Wed', '02:30 PM'), 0)).toEqual({ weekday: 4, hour: 14, minute: 30 });
  });
  it('wraps to the day before for an early class', () => {
    expect(weeklyAt(slot('Tue', '12:10 AM'), 30)).toEqual({ weekday: 2, hour: 23, minute: 40 });
  });
  it('Sunday wraps back to Saturday', () => {
    expect(weeklyAt(slot('Sun', '12:00 AM'), 15)).toEqual({ weekday: 7, hour: 23, minute: 45 });
  });
});
