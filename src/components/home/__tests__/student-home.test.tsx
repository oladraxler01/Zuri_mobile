import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { StudentHome, StudentHomeSkeleton, type HomeActions } from '@/components/home/student-home';
import type { ShortcutId } from '@/services/home-memory';
import type { BentoHomeData } from '@/utils/home-bento';

const mockClipboard = jest.fn();
jest.mock('expo-clipboard', () => ({ getStringAsync: () => mockClipboard() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const data: BentoHomeData = {
  nextClass: { slotId: 's1', courseId: 'c1', courseCode: 'CSC 201', title: 'Data Structures', venue: 'Lab 2', startTime: '10:00 AM', when: 'in 25 min', inProgress: false },
  readiness: null,
  week: { minutes: 222, streak: 4, goalMinutes: 300, days: [] },
  due: [{ id: 'a1', title: 'Problem set 3', courseCode: 'MTH 201', when: 'Due Sun, 11:59 PM', days: 2, icon: 'document-text-outline' }],
  weakTopic: null,
  today: null,
};
const actions = () =>
  Object.fromEntries(['record', 'search', 'notifications', 'startClass', 'openClass', 'joinOnline', 'addTimetable', 'openDue', 'openWeek'].map((k) => [k, jest.fn()])) as unknown as jest.Mocked<HomeActions>;

const card = () => ({
  picked: ['ask', 'bubbles', 'course'] as ShortcutId[],
  onPick: jest.fn(),
  shortcuts: (['ask', 'bubbles', 'course', 'files'] as const).map((id) => ({ id, icon: 'book-outline' as const, label: id === 'course' ? 'CSC 201' : id, name: `The ${id}`, onPress: jest.fn() })),
});

const show = async (over: Partial<BentoHomeData> = {}, unread = 0) => {
  const a = actions();
  await render(<StudentHome card={card()} data={{ ...data, ...over }} greeting="Morning, Ada" unread={unread} actions={a} />);
  return a;
};

it('offers to get ready before class, and to start once it is on', async () => {
  const a = await show();
  await fireEvent.press(screen.getByText('Get ready'));
  expect(a.openClass).toHaveBeenCalledWith('s1');
  const b = await show({ nextClass: { ...data.nextClass!, inProgress: true } });
  await fireEvent.press(screen.getByText('Start class'));
  expect(b.startClass).toHaveBeenCalledWith('c1');
});

it('offers Join when the class on now is online', async () => {
  const a = await show({ nextClass: { ...data.nextClass!, inProgress: true, meetingUrl: 'https://meet.google.com/abc-defg-hij' } });
  await fireEvent.press(screen.getByText('Join class'));
  expect(a.joinOnline).toHaveBeenCalledWith('https://meet.google.com/abc-defg-hij');
});

it('shows only what is due next, and the rest behind the week', async () => {
  const a = await show({}, 2);
  await fireEvent.press(screen.getByLabelText('Problem set 3, Due Sun, 11:59 PM'));
  expect(a.openDue).toHaveBeenCalledWith('a1');
  expect(screen.queryByText('See your week')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Your week, 3h 42m studied'));
  expect(a.openWeek).toHaveBeenCalled();
  expect(screen.getByLabelText('Notifications, 2 unread')).toBeTruthy();
});

it('gives a new student one thing to do', async () => {
  const a = await show({ nextClass: null, due: [] });
  await fireEvent.press(screen.getByLabelText('Add your timetable'));
  expect(a.addTimetable).toHaveBeenCalled();
});

it('starts someone brand new with a lecture, and the timetable second', async () => {
  const a = actions();
  await render(<StudentHome card={card()} data={{ ...data, nextClass: null, due: [] }} greeting="Morning" unread={0} firstTime actions={a} />);
  expect(screen.getByText('No lectures yet')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Record a lecture'));
  expect(a.record).toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Add your timetable'));
  expect(a.addTimetable).toHaveBeenCalled();
});

it('has one set of quick actions, in the card, which the student chooses', async () => {
  const c = card();
  await render(<StudentHome card={c} data={data} greeting="Morning, Ada" unread={0} actions={actions()} />);
  await fireEvent.press(screen.getByLabelText('CSC 201'));
  expect(c.shortcuts[2].onPress).toHaveBeenCalled();
  expect(screen.queryByLabelText('files')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Change your quick actions'));
  expect(screen.getByText('Pick up to 4. A new one replaces the oldest.')).toBeTruthy();
  expect(screen.getByLabelText('The ask')).toBeChecked();
  await fireEvent.press(screen.getByLabelText('The files'));
  expect(c.onPick).toHaveBeenCalledWith('files');
});

describe('the link card', () => {
  const links = { open: jest.fn(), make: jest.fn() };
  beforeEach(() => jest.clearAllMocks());
  const showLinks = () => render(<StudentHome card={card()} data={data} greeting="Morning, Ada" unread={0} actions={{ ...actions(), links }} />);

  it('is there only where bubbles are on', async () => {
    await show();
    expect(screen.queryByText('Got a link?')).toBeNull();
  });

  it('reads the clipboard only when Paste is tapped, and opens the link straight away', async () => {
    mockClipboard.mockResolvedValue('CSC 200 level is on Zuri: 2 courses. Add it: https://app.zurilearn.com/c/AB23CD45 see you');
    await showLinks();
    expect(mockClipboard).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Paste'));
    await waitFor(() => expect(links.open).toHaveBeenCalledWith('/c/AB23CD45'));
  });

  it('says what is wrong, and clears it once they type', async () => {
    mockClipboard.mockResolvedValue('https://example.com/c/AB23CD45');
    await showLinks();
    await fireEvent.press(screen.getByText('Paste'));
    expect(await screen.findByText('That’s not a Zuri link.')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Paste a Zuri link'), 'h');
    expect(screen.queryByText('That’s not a Zuri link.')).toBeNull();
    expect(links.open).not.toHaveBeenCalled();
  });

  it('still works when the clipboard is empty or can’t be read', async () => {
    mockClipboard.mockRejectedValue(new Error('denied'));
    await showLinks();
    await fireEvent.press(screen.getByText('Paste'));
    expect(await screen.findByText('Copy the link first, then tap Paste.')).toBeTruthy();
  });

  it('takes one pasted with the keyboard, and goes to making one', async () => {
    await showLinks();
    await fireEvent.changeText(screen.getByLabelText('Paste a Zuri link'), 'leximobile://s/XY12');
    expect(links.open).toHaveBeenCalledWith('/s/XY12');
    await fireEvent.press(screen.getByText('Make a link for your class'));
    expect(links.make).toHaveBeenCalled();
  });
});

it('has a loading state', async () => {
  await render(<StudentHomeSkeleton />);
  expect(screen.getByLabelText('Loading your day')).toBeTruthy();
});
