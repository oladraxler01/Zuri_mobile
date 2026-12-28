/** What sign-up no longer asks, and when it's asked instead. */
import React from 'react';
import { act, render } from '@testing-library/react-native';
import { useOfferReminders } from '@/hooks/use-offer-reminders';
import { withoutOldDefaults } from '@/utils/old-defaults';

const mockReplace = jest.fn();
const mockPermission = jest.fn();
let mockReminders = true;
jest.mock('expo-router', () => ({ router: { replace: (...a: unknown[]) => mockReplace(...a) } }));
jest.mock('@/services/notifications', () => ({ getNotificationPermission: () => mockPermission() }));
jest.mock('@/context/academic-context', () => ({ useAcademic: () => ({ state: { preferences: { lectureReminders: mockReminders } } }) }));

const goOn = async () => {
  mockReplace.mockClear();
  let offer!: ReturnType<typeof useOfferReminders>;
  const Probe = () => {
    offer = useOfferReminders();
    return null;
  };
  await render(<Probe />);
  await act(() => offer('/(tabs)'));
  return mockReplace.mock.calls[0][0];
};

it('asks about reminders once there is a class or deadline, and only until it has an answer', async () => {
  mockPermission.mockResolvedValue('undetermined');
  expect(await goOn()).toEqual({ pathname: '/permissions/notifications', params: { next: '/(tabs)' } });
  for (const answered of ['granted', 'denied', 'unsupported']) {
    mockPermission.mockResolvedValue(answered);
    expect(await goOn()).toBe('/(tabs)');
  }
  mockPermission.mockResolvedValue('undetermined');
  mockReminders = false; // said "Not now"
  expect(await goOn()).toBe('/(tabs)');
});

it('never leaves someone at a university they didn’t choose', () => {
  const filledIn = { studentName: '', university: 'Veritas University', department: 'Computer Science', level: '200L', faculty: 'Faculty of Natural & Applied Sciences' };
  expect(withoutOldDefaults(filledIn)).toEqual({ studentName: '', university: '', department: '', level: '', faculty: '' });
  const chosen = { ...filledIn, studentName: 'Ada Obi' };
  expect(withoutOldDefaults(chosen)).toBe(chosen);
  const other = { ...filledIn, level: '300L' };
  expect(withoutOldDefaults(other)).toBe(other);
});
