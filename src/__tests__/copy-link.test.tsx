/** Copy links: what's sent, what a classmate gets, and that nothing of theirs is changed. */
import React from 'react';
import { Share } from 'react-native';
import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import CopyLinkScreen from '@/app/s/[code]';
import type { CourseItem, TimetableSlot } from '@/context/academic-context';
import { useSendCopy } from '@/hooks/use-send-copy';
import { apiRequest } from '@/services/api-client';
import { copyOf, planCopy, takeCopyLink } from '@/services/copy-link-api';
import type { Assessment } from '@/types/planner';

let mockUser: { id: string } | null = { id: 'u1' };
let mockFlag = true;
let mockCourses: object[] = [];
let mockSlots: object[] = [];
let mockDue: object[] = [];
const mockAddCourse = jest.fn((_c: object) => 'new1');
const mockAddSlot = jest.fn();
const mockAddDue = jest.fn();
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ code: 'AB23CD45' }),
}));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ user: mockUser }) }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('@/context/academic-context', () => ({
  useAcademic: () => ({ hydrated: true, state: { courses: mockCourses, timetable: mockSlots }, addCourse: mockAddCourse, addTimetableSlot: mockAddSlot }),
}));
jest.mock('@/context/planner-context', () => ({ usePlanner: () => ({ hydrated: true, assessments: mockDue, addAssessment: mockAddDue }) }));
jest.mock('@/services/feature-flags', () => ({ ...jest.requireActual('@/services/feature-flags'), useFlag: () => mockFlag }));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const api = apiRequest as jest.Mock;
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const DUE = inDays(5);
const course = { id: 'c1', code: 'CSC 201', title: 'Programming', units: 3, lecturer: 'Dr Obi' } as CourseItem;
const slot = { id: 's1', courseId: 'c1', courseCode: 'CSC 201', day: 'Mon', startTime: '02:00 PM', endTime: '04:00 PM', venue: 'LT 1' } as TimetableSlot;
const due = { id: 'a1', kind: 'test', courseId: 'c1', courseCode: 'CSC 201', title: 'Test 1', dueAt: DUE, notes: 'I am behind', status: 'todo', steps: [], createdAt: DUE } as Assessment;
const old = { ...due, id: 'a0', title: 'Gone', dueAt: inDays(-3) };
const sent = copyOf('CSC 201', [course], [slot], [due, old]);
const nobody = { courses: [], timetable: [], assessments: [] };

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockUser = { id: 'u1' };
  mockFlag = true;
  mockCourses = [];
  mockSlots = [];
  mockDue = [];
  api.mockImplementation(async (path: string) =>
    path.includes('/preview/') ? { code: 'AB23CD45', title: 'CSC 201', courses: [{ code: 'CSC 201', title: 'Programming', classes: 1 }], deadlines: 1 } : { ...sent, code: 'AB23CD45', mine: false },
  );
});

it('sends the course, its times and what is coming up, never notes or old deadlines', () => {
  expect(sent.courses[0]).toMatchObject({ code: 'CSC 201', classes: [{ day_of_week: 1, start_time: '14:00', end_time: '16:00', venue: 'LT 1' }] });
  expect(sent.deadlines.map((d) => d.title)).toEqual(['Test 1']);
  expect(JSON.stringify(sent)).not.toContain('I am behind');
});

it('keeps the class times a student already has, and never adds a deadline twice', () => {
  expect(planCopy(sent, nobody).size).toEqual({ courses: 1, classes: 1, deadlines: 1 });
  const typed = { ...course, id: 'x', code: 'csc201' };
  expect(planCopy(sent, { ...nobody, courses: [typed] }).size).toEqual({ courses: 0, classes: 1, deadlines: 1 });
  const theirs = { ...slot, courseId: 'x', day: 'Fri' as const };
  expect(planCopy(sent, { ...nobody, courses: [typed], timetable: [theirs] }).size).toEqual({ courses: 0, classes: 0, deadlines: 1 });
  expect(planCopy(sent, { courses: [typed], timetable: [theirs], assessments: [{ ...due, courseId: 'x', title: 'test 1 ' }] }).courses).toEqual([]);
});

it('one tap adds everything', async () => {
  await render(<CopyLinkScreen />);
  await fireEvent.press(await screen.findByText('Add to mine'));
  expect(mockAddCourse).toHaveBeenCalledWith(expect.objectContaining({ code: 'CSC 201', title: 'Programming', lecturer: 'Dr Obi' }));
  expect(mockAddSlot).toHaveBeenCalledWith(expect.objectContaining({ courseId: 'new1', day: 'Mon', startTime: '02:00 PM', endTime: '04:00 PM' }));
  expect(mockAddDue).toHaveBeenCalledWith(expect.objectContaining({ courseId: 'new1', title: 'Test 1', dueAt: DUE }));
  expect(await screen.findByText('Added')).toBeTruthy();
});

it('says so when they already have it all', async () => {
  mockCourses = [course];
  mockSlots = [slot];
  mockDue = [due];
  await render(<CopyLinkScreen />);
  expect(await screen.findByText('You already have all of this.')).toBeTruthy();
  expect(screen.queryByText('Add to mine')).toBeNull();
});

it('a signed-out student sees what it is, and the link waits for them to sign up', async () => {
  mockUser = null;
  await render(<CopyLinkScreen />);
  await fireEvent.press(await screen.findByText('Sign up to add it'));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/onboarding/welcome'));
  expect(api.mock.calls.every(([path]) => path.includes('/preview/'))).toBe(true);
  expect(await takeCopyLink()).toBe('AB23CD45');
  expect(await takeCopyLink()).toBeNull();
});

it('a bad one can be reported', async () => {
  await render(<CopyLinkScreen />);
  await fireEvent.press(await screen.findByText('Report this'));
  await fireEvent.changeText(screen.getByLabelText('What’s wrong with it?'), 'Rude');
  await fireEvent.press(screen.getByText('Send report'));
  expect(await screen.findByText('Reported. Zuri will look at it.')).toBeTruthy();
  expect(api).toHaveBeenCalledWith('/academic/copy-links/AB23CD45/report', { method: 'POST', body: { reason: 'Rude' } });
});

it('sending makes a link and opens the share sheet; it is off where the flag is', async () => {
  mockCourses = [course];
  mockSlots = [slot];
  mockDue = [due];
  const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
  const { result, rerender } = await renderHook(() => useSendCopy());
  await act(async () => result.current!.course('c1', 'CSC 201'));
  expect(share.mock.calls[0][0]).toEqual({ message: 'CSC 201: 1 class a week, 1 deadline. Tap to add it to your Zuri, no typing:\nhttps://app.zurilearn.com/s/AB23CD45' });
  mockFlag = false;
  await rerender({});
  expect(result.current).toBeNull();
});
