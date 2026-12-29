/** Class packs: the link, setting up in one tap, and the course rep's small screen. */
import React from 'react';
import { Share } from 'react-native';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import './helpers/unhurried';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import ClassLinkScreen from '@/app/c/[code]';
import ClassScreen from '@/app/class/index';
import { apiRequest } from '@/services/api-client';
import { takeClassLink } from '@/services/class-pack-api';

let mockUser: { id: string } | null = { id: 'u1' };
const mockSync = jest.fn(async () => {});
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => ({ code: 'AB23CD45' }),
    useFocusEffect: (fn: () => void) => useEffect(fn, [fn]),
  };
});
jest.mock('@/context/session-context', () => ({ useSession: () => ({ user: mockUser }) }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('@/context/academic-context', () => ({
  useAcademic: () => ({ syncFromServer: mockSync, state: { university: 'University of Lagos', department: 'Computer Science', level: '200L', courses: [{ id: 'l1', serverId: 'sc1', code: 'CSC 201' }] } }),
}));
jest.mock('@/context/materials-context', () => ({
  useMaterials: () => ({
    materials: [
      { id: 'a', serverId: 'm1', uploaded: true, name: 'Week 1', category: 'notes', courseId: 'l1' },
      { id: 'b', serverId: 'm2', uploaded: true, name: 'Old exam', category: 'past-questions', courseId: 'l1' },
      { id: 'c', uploaded: false, name: 'Still uploading', category: 'notes' },
    ],
  }),
}));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const api = apiRequest as jest.Mock;
const courses = [
  { id: 'p1', code: 'CSC 201', title: 'Programming', classes: 2, files: 0, my_course_id: 'sc1' },
  { id: 'p2', code: 'MTH 201', title: 'Calculus', classes: 1, files: 0, my_course_id: 'sc2' },
];
const preview = { code: 'AB23CD45', name: 'Computer Science 200L', school: 'University of Lagos', department: 'Computer Science', level: 200, courses, files: 34, members: 3 };
const task = (key: string, done = false) => ({ key, done, count: 0, target: 3 });
const pack = { ...preview, id: 'cp1', files: [], status: 'approved', role: 'rep', members: 3, active: 2, tasks: ['courses', 'notes', 'approved', 'members'].map((k) => task(k)) };
let packs: object[] = [];
const calls = () => api.mock.calls.map(([path, o]) => `${o?.method ?? 'GET'} ${path}`);

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockUser = { id: 'u1' };
  packs = [];
  api.mockImplementation(async (path: string) => {
    if (path.includes('/preview/')) return preview;
    if (path.endsWith('/mine')) return { packs, can_approve: false };
    return pack;
  });
});

it('a signed-out student sees the class, and the link waits for them to sign up', async () => {
  mockUser = null;
  await render(<ClassLinkScreen />);
  expect(await screen.findByText('2 courses, timetable, 34 notes')).toBeTruthy();
  expect(api.mock.calls[0][1]).toMatchObject({ auth: false });
  await fireEvent.press(screen.getByText('Sign up to set it up'));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/onboarding/welcome'));
  expect(calls().some((c) => c.includes('/join/'))).toBe(false);
  expect(await takeClassLink()).toBe('AB23CD45');
  expect(await takeClassLink()).toBeNull(); // once
});

it('sets the class up in one tap, without the courses they left out', async () => {
  await render(<ClassLinkScreen />);
  await fireEvent.press(await screen.findByText('Choose courses'));
  await fireEvent.press(screen.getByLabelText('MTH 201, added'));
  await fireEvent.press(screen.getByText('Done'));
  await fireEvent.press(screen.getByText('Set up my class'));
  expect(await screen.findByText('Your class is set up')).toBeTruthy();
  expect(api).toHaveBeenCalledWith('/academic/class-packs/join/AB23CD45', { method: 'POST', body: { skip: ['p2'] } });
  expect(mockSync).toHaveBeenCalled();
});

it('says when a link is not ready', async () => {
  api.mockRejectedValue(new Error('This class link isn’t ready yet'));
  await render(<ClassLinkScreen />);
  expect(await screen.findByText('This class link isn’t ready yet')).toBeTruthy();
});

it('starts a class from what Zuri already knows', async () => {
  await render(<ClassScreen />);
  await fireEvent.press(await screen.findByText('Set up my class'));
  await fireEvent.press(screen.getByText('Start'));
  await waitFor(() => expect(calls()).toContain('POST /academic/class-packs/cp1/fill'));
  expect(api).toHaveBeenCalledWith('/academic/class-packs', { method: 'POST', body: { institution_name: 'University of Lagos', department: 'Computer Science', level: 200 } });
});

it('gives the rep a message with the link, only once approved', async () => {
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
  packs = [{ ...pack, status: 'pending' }];
  const view = await render(<ClassScreen />);
  expect(await screen.findByText('Zuri is checking your class. We’ll tell you.')).toBeTruthy();
  expect(screen.queryByText('Send the class link')).toBeNull();
  await view.unmount();
  packs = [pack];
  await render(<ClassScreen />);
  await waitFor(() => expect(screen.getByText('Send the class link')).toBeTruthy());
  await fireEvent.press(screen.getByText('Send the class link'));
  expect((share.mock.calls[0][0] as { message: string }).message).toContain('https://app.zurilearn.com/c/AB23CD45');
  expect(screen.getByText('classmates in, 2 active this week')).toBeTruthy();
});

it('adds the rep’s own uploaded notes, never past questions', async () => {
  packs = [pack];
  await render(<ClassScreen />);
  await fireEvent.press(await screen.findByLabelText('CSC 201, Add notes'));
  await fireEvent.press(screen.getByText('Add notes'));
  expect(screen.queryByText('Old exam')).toBeNull();
  expect(screen.queryByText('Still uploading')).toBeNull();
  await fireEvent.press(screen.getByText('Week 1'));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs/cp1/files', { method: 'POST', body: { pack_course_id: 'p1', material_id: 'm1' } }));
});

it('a student reads the notes and can report one, but can’t change the class', async () => {
  packs = [{ ...pack, role: 'student', tasks: undefined, files: [{ id: 'f1', pack_course_id: 'p1', material_id: 'm1', title: 'Week 1', mine: false, created_at: '2026-12-28T00:00:00Z' }], courses: [{ ...courses[0], files: 1 }] }];
  await render(<ClassScreen />);
  await fireEvent.press(await screen.findByLabelText('CSC 201, 1 note'));
  expect(screen.queryByText('Add notes')).toBeNull();
  expect(screen.queryByText('Remove this course')).toBeNull();
  await fireEvent.press(screen.getByText('Week 1'));
  expect(screen.queryByText('Remove from the class')).toBeNull();
  await fireEvent.press(screen.getByText('Report this file'));
  await fireEvent.changeText(screen.getByLabelText('What’s wrong?'), 'Not ours');
  await fireEvent.press(screen.getByText('Send report'));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs/cp1/files/f1/report', { method: 'POST', body: { reason: 'Not ours' } }));
});
