/** What sign-up no longer asks, and when it's asked instead. */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AppState, Linking } from 'react-native';
import NotificationPermissionScreen from '@/app/permissions/notifications';
import { useHomeOffer, useOfferReminders } from '@/hooks/use-offer-reminders';
import { noteOffered, shouldOffer } from '@/services/notification-offer';
import { withoutOldDefaults } from '@/utils/old-defaults';

const mockRouter = { replace: jest.fn(), push: jest.fn(), back: jest.fn(), canGoBack: () => true };
const mockPermission = jest.fn();
const mockRequest = jest.fn();
const mockUpdate = jest.fn();
let mockBusy = false;
let mockTimetable: object[] = [];
jest.mock('expo-router', () => ({
  router: { replace: (...a: unknown[]) => mockRouter.replace(...a), push: (...a: unknown[]) => mockRouter.push(...a), back: () => mockRouter.back(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
  useFocusEffect: (fn: () => void) => jest.requireActual('react').useEffect(fn, [fn]),
}));
jest.mock('@/services/notifications', () => ({ getNotificationPermission: () => mockPermission(), requestNotificationPermission: () => mockRequest() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/services/recording/busy', () => ({ isRecordingBusy: () => mockBusy }));
jest.mock('@/context/academic-context', () => ({
  useAcademic: () => ({ state: { preferences: { reminderLeadMinutes: 15 }, timetable: mockTimetable, courses: [] }, updatePreferences: mockUpdate }),
}));

const DAY = 24 * 60 * 60 * 1000;
beforeEach(async () => {
  jest.clearAllMocks();
  mockBusy = false;
  mockTimetable = [];
  mockPermission.mockResolvedValue('undetermined');
  await AsyncStorage.clear();
});

const goOn = async () => {
  mockRouter.replace.mockClear();
  let offer!: ReturnType<typeof useOfferReminders>;
  const Probe = () => {
    offer = useOfferReminders();
    return null;
  };
  await render(<Probe />);
  await act(() => offer('/(tabs)'));
  return mockRouter.replace.mock.calls[0][0];
};

it('offers notifications once there is a class or deadline, unless they are on already', async () => {
  expect(await goOn()).toEqual({ pathname: '/permissions/notifications', params: { next: '/(tabs)' } });
  for (const answered of ['granted', 'unsupported']) {
    mockPermission.mockResolvedValue(answered);
    expect(await goOn()).toBe('/(tabs)');
  }
});

it('takes "Not now" for an answer: again after 3 days, after 2 weeks, then never', async () => {
  const start = Date.now();
  expect(await shouldOffer(true, start)).toBe(true);
  await noteOffered(start);
  expect(await shouldOffer(true, start + 2 * DAY)).toBe(false);
  expect(await shouldOffer(true, start + 3 * DAY)).toBe(true);
  await noteOffered(start + 3 * DAY);
  expect(await shouldOffer(true, start + 16 * DAY)).toBe(false);
  expect(await shouldOffer(true, start + 17 * DAY)).toBe(true);
  await noteOffered(start + 17 * DAY);
  expect(await shouldOffer(true, start + 900 * DAY)).toBe(false);
});

it('waits until the second day when there is nothing to be told about yet', async () => {
  const start = Date.now();
  expect(await shouldOffer(false, start)).toBe(false);
  expect(await shouldOffer(false, start + DAY / 2)).toBe(false);
  expect(await shouldOffer(false, start + DAY)).toBe(true);
});

describe('on Home', () => {
  const Home = () => (useHomeOffer(true, true), null);
  const wait = () => act(async () => void (await new Promise((r) => setTimeout(r, 1650))));
  it('is offered after a moment', async () => {
    await render(<Home />);
    expect(mockRouter.push).not.toHaveBeenCalled();
    await wait();
    expect(mockRouter.push).toHaveBeenCalledWith('/permissions/notifications');
  });
  it('is not when they have already gone somewhere else, or are recording', async () => {
    const view = await render(<Home />);
    await view.unmount();
    await wait();
    mockBusy = true;
    await render(<Home />);
    await wait();
    expect(mockRouter.push).not.toHaveBeenCalled();
  });
});

describe('the screen', () => {
  // Leaving is ignored for a moment after the last one (leaveLayer).
  const open = async () => {
    await act(async () => void (await new Promise((r) => setTimeout(r, 450))));
    await render(<NotificationPermissionScreen />);
    await act(async () => {});
  };
  it('says what they get, with their own class, before the phone asks anything', async () => {
    mockTimetable = [{ courseCode: 'MTH 101', venue: 'Hall B' }];
    await open();
    expect(screen.getByLabelText(/MTH 101 starts in 15 min. Hall B/)).toBeTruthy();
    for (const t of ['Get to class on time', 'Hand work in on time', 'Know when your notes are ready', 'Know what to read today']) expect(screen.getByText(t)).toBeTruthy();
    expect(mockRequest).not.toHaveBeenCalled();
  });
  it('turns reminders on when they allow it', async () => {
    mockRequest.mockResolvedValue('granted');
    await open();
    await fireEvent.press(screen.getByText('Turn on notifications'));
    expect(mockUpdate).toHaveBeenCalledWith({ lectureReminders: true, studyReminders: true });
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });
  it.each(['undetermined', 'denied'])('goes on when they tell the phone no (%s), and doesn’t ask twice', async (answer) => {
    mockRequest.mockResolvedValue(answer);
    await open();
    await fireEvent.press(screen.getByText('Turn on notifications'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockUpdate).not.toHaveBeenCalled();
  });
  it('"Not now" changes nothing: reminders still work if they turn notifications on later', async () => {
    await open();
    await fireEvent.press(screen.getByText('Not now'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
    expect(mockRequest).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(await shouldOffer(true)).toBe(false);
  });
  it('sends them to phone settings when the phone won’t ask any more, and notices when they come back', async () => {
    let change!: (s: string) => void;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_, fn) => ((change = fn as never), { remove: () => {} }) as never);
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    mockPermission.mockResolvedValue('denied');
    await open();
    await fireEvent.press(screen.getByText('Open phone settings'));
    expect(settings).toHaveBeenCalled();
    await act(async () => change('active'));
    expect(mockRouter.back).not.toHaveBeenCalled(); // still off
    mockPermission.mockResolvedValue('granted');
    await act(async () => change('active'));
    expect(mockRouter.back).toHaveBeenCalledTimes(1);
  });
});

it('never leaves someone at a university they didn’t choose', () => {
  const filledIn = { studentName: '', university: 'Veritas University', department: 'Computer Science', level: '200L', faculty: 'Faculty of Natural & Applied Sciences' };
  expect(withoutOldDefaults(filledIn)).toEqual({ studentName: '', university: '', department: '', level: '', faculty: '' });
  const chosen = { ...filledIn, studentName: 'Ada Obi' };
  expect(withoutOldDefaults(chosen)).toBe(chosen);
  const other = { ...filledIn, level: '300L' };
  expect(withoutOldDefaults(other)).toBe(other);
});
