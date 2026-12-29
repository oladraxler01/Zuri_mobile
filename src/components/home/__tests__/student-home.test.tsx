import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { StudentHome, StudentHomeSkeleton, type HomeActions } from '@/components/home/student-home';
import type { ShortcutId } from '@/services/home-memory';
import type { BentoHomeData } from '@/utils/home-bento';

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
  Object.fromEntries(['record', 'ask', 'upload', 'practise', 'search', 'notifications', 'startClass', 'openClass', 'joinOnline', 'addTimetable', 'openDue', 'openWeek', 'openHistory'].map((k) => [k, jest.fn()])) as unknown as jest.Mocked<HomeActions>;

const card = () => ({
  picked: ['research', 'timetable', 'course'] as ShortcutId[],
  onPick: jest.fn(),
  lastOpened: 'Binary trees',
  shortcuts: (['course', 'research', 'timetable', 'files'] as const).map((id) => ({ id, icon: 'book-outline' as const, label: id === 'course' ? 'CSC 201' : id, name: `The ${id}`, onPress: jest.fn() })),
});

const show = async (over: Partial<BentoHomeData> = {}, unread = 0) => {
  const a = actions();
  await render(<StudentHome card={card()} data={{ ...data, ...over }} greeting="Morning, Ada" unread={unread} actions={a} />);
  return a;
};

it('puts the four quick actions first, each doing one thing', async () => {
  const a = await show();
  for (const [label, key] of [['Record', 'record'], ['Ask', 'ask'], ['Upload', 'upload'], ['Practise', 'practise']] as const) {
    await fireEvent.press(screen.getByLabelText(label));
    expect(a[key]).toHaveBeenCalledTimes(1);
  }
});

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
  await fireEvent.press(screen.getByText('Add timetable'));
  expect(a.addTimetable).toHaveBeenCalled();
});

it('starts someone brand new with a lecture, and the timetable second', async () => {
  const a = actions();
  await render(<StudentHome card={card()} data={{ ...data, nextClass: null, due: [] }} greeting="Morning" unread={0} firstTime actions={a} />);
  expect(screen.getByText('No lectures yet')).toBeTruthy();
  await fireEvent.press(screen.getByText('Record a lecture'));
  expect(a.record).toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Add your timetable'));
  expect(a.addTimetable).toHaveBeenCalled();
});

it('has a small way in to the class, only where class packs are on', async () => {
  const a = await show();
  expect(screen.queryByLabelText('Your class and course rep')).toBeNull();
  const myClass = jest.fn();
  await render(<StudentHome card={card()} data={data} greeting="Morning, Ada" unread={0} actions={{ ...a, myClass }} />);
  await fireEvent.press(screen.getByLabelText('Your class and course rep'));
  expect(myClass).toHaveBeenCalled();
});

it('has one card: the week, the chosen shortcuts with the latest course, and History', async () => {
  const a = actions();
  const c = card();
  await render(<StudentHome card={c} data={data} greeting="Morning, Ada" unread={0} actions={a} />);
  await fireEvent.press(screen.getByLabelText('CSC 201'));
  expect(c.shortcuts[0].onPress).toHaveBeenCalled();
  expect(screen.queryByLabelText('files')).toBeNull();
  await fireEvent.press(screen.getByLabelText('History, last opened Binary trees'));
  expect(a.openHistory).toHaveBeenCalled();
  await fireEvent.press(screen.getByLabelText('Choose your shortcuts'));
  await fireEvent.press(screen.getByLabelText('The files'));
  expect(c.onPick).toHaveBeenCalledWith('files');
  expect(screen.getByLabelText('The research, on your card')).toBeTruthy();
});

it('has a loading state', async () => {
  await render(<StudentHomeSkeleton />);
  expect(screen.getByLabelText('Loading your day')).toBeTruthy();
});
