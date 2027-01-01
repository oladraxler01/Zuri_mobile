/** Bubbles: making one, its link, what's in it, and staying safe. */
import React from 'react';
import { Alert, Share } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import BubbleLinkScreen from '@/app/c/[code]';
import BubbleScreen from '@/app/class/[id]';
import BubblesScreen from '@/app/class/index';
import NewBubbleScreen from '@/app/class/new';
import BubbleReviewScreen from '@/app/class/review';
import { apiRequest } from '@/services/api-client';
import { bubbleMessage, takeClassLink, type ClassPack } from '@/services/class-pack-api';

let mockUser: { id: string } | null = { id: 'u1' };
let mockOnline = true;
let mockParams: Record<string, string> = {};
const mockPermission = jest.fn(async () => 'granted');
jest.mock('@/services/notifications', () => ({ getNotificationPermission: () => mockPermission() }));
let mockCourses: object[] = [];
const mockSync = jest.fn(async () => {});
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (fn: () => void) => useEffect(fn, [fn]),
  };
});
jest.mock('@/context/session-context', () => ({ useSession: () => ({ user: mockUser }) }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('@/context/academic-context', () => ({
  useAcademic: () => ({ syncFromServer: mockSync, state: { university: 'University of Lagos', department: 'Computer Science', level: '200L', courses: mockCourses } }),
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
const preview = { code: 'AB23CD45', name: 'CSC 200 level', owner: 'Ada Obi', school: 'University of Lagos', department: 'Computer Science', level: 200, courses, files: 34, members: 3 };
const mine = { ...preview, id: 'cp1', files: [], status: 'approved', link_off: false, role: 'rep', owner_id: 'u1', is_owner: true, members: 3, active: 2 } as unknown as ClassPack;
const theirs = { ...mine, role: 'student', owner_id: 'u9', is_owner: false, members: undefined } as ClassPack;
const file = { id: 'f1', pack_course_id: null, material_id: 'm1', title: 'Exam AOC', mine: false, created_at: '2026-12-28T00:00:00Z' };
let packs: object[] = [];
let link: object = {};
const calls = () => api.mock.calls.map(([path, o]) => `${o?.method ?? 'GET'} ${path}`);
/** Press the last button of the question on screen ("Delete", "Block", "Leave"). */
const sayYes = async () => {
  const buttons = (Alert.alert as jest.Mock).mock.calls.at(-1)![2];
  await act(async () => buttons.at(-1).onPress());
};

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  await AsyncStorage.clear();
  mockUser = { id: 'u1' };
  mockOnline = true;
  mockParams = { code: 'AB23CD45', id: 'cp1' };
  mockCourses = [
    { id: 'l1', serverId: 'sc1', code: 'CSC 201', title: 'Programming' },
    { id: 'l3', serverId: 'sc3', code: 'PHY 201', title: 'Optics' },
  ];
  packs = [];
  link = { ...preview, id: 'cp1', owner_id: 'u9', joined: false };
  api.mockImplementation(async (path: string) => {
    if (path.includes('/preview/')) return preview;
    if (path.includes('/link/')) return link;
    if (path.endsWith('/mine')) return { packs, can_approve: false };
    return mine;
  });
});

describe('a link', () => {
  it('signed out: shows whose it is and what’s inside, and waits for the sign-up', async () => {
    mockUser = null;
    await render(<BubbleLinkScreen />);
    expect(await screen.findByText('Made by Ada Obi')).toBeTruthy();
    expect(screen.getByText('2 courses, timetable, 34 files')).toBeTruthy();
    expect(api.mock.calls[0][1]).toMatchObject({ auth: false });
    await fireEvent.press(screen.getByText('Sign up to add it'));
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/onboarding/welcome'));
    expect(calls().some((c) => c.includes('/join/'))).toBe(false);
    expect(await takeClassLink()).toBe('AB23CD45');
    expect(await takeClassLink()).toBeNull(); // once
  });

  it('adds everything in one tap, without what they turned off', async () => {
    await render(<BubbleLinkScreen />);
    await fireEvent.press(await screen.findByLabelText('MTH 201, on'));
    await fireEvent.press(screen.getByText('Add this bubble'));
    expect(await screen.findByText('Added: 1 course, timetable, 34 files')).toBeTruthy();
    expect(screen.getByText(/You don’t need this link again/)).toBeTruthy();
    expect(api).toHaveBeenCalledWith('/academic/class-packs/join/AB23CD45', { method: 'POST', body: { skip: ['p2'] } });
    expect(mockSync).toHaveBeenCalled();
  });

  it('goes in by itself when they asked before signing up, once', async () => {
    mockParams = { ...mockParams, add: '1' };
    mockPermission.mockResolvedValueOnce('undetermined');
    await render(<BubbleLinkScreen />);
    expect(await screen.findByText('Added: 2 courses, timetable, 34 files')).toBeTruthy();
    expect(calls().filter((c) => c.includes('/join/'))).toHaveLength(1);
    await fireEvent.press(await screen.findByText('Turn on notifications'));
    expect(router.push).toHaveBeenCalledWith('/permissions/notifications');
  });

  it('an empty bubble can be added too', async () => {
    link = { ...link, courses: [], files: 0 };
    await render(<BubbleLinkScreen />);
    expect(await screen.findByText('Nothing here yet. Add this bubble, and your phone tells you when something comes.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Add this bubble'));
    expect(await screen.findByText('Added')).toBeTruthy();
  });

  it('opens the bubble they made, with nothing to report', async () => {
    link = { ...link, joined: true, owner_id: 'u1' };
    await render(<BubbleLinkScreen />);
    await fireEvent.press(await screen.findByText('See it'));
    expect(screen.queryByText('Report this bubble')).toBeNull();
    expect(router.replace).toHaveBeenCalledWith({ pathname: '/class/[id]', params: { id: 'cp1' } });
  });

  it('can be reported before adding it', async () => {
    await render(<BubbleLinkScreen />);
    await fireEvent.press(await screen.findByText('Report this bubble'));
    await fireEvent.changeText(screen.getByLabelText('What’s wrong?'), 'Spam');
    await fireEvent.press(screen.getByText('Send report'));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs/report/AB23CD45', { method: 'POST', body: { reason: 'Spam' } }));
  });

  it('says when it has stopped working, and when the phone is offline', async () => {
    api.mockRejectedValue(new Error('This link has stopped working'));
    const view = await render(<BubbleLinkScreen />);
    expect(await screen.findByText('This link has stopped working')).toBeTruthy();
    await view.unmount();
    mockOnline = false;
    await render(<BubbleLinkScreen />);
    expect(screen.getByText('You’re offline')).toBeTruthy();
  });
});

describe('making one', () => {
  it('needs only a name; who it’s for comes from the profile', async () => {
    await render(<NewBubbleScreen />);
    await fireEvent.changeText(screen.getByLabelText('Name'), 'CSC 200 level');
    await fireEvent.press(screen.getByText('Make bubble'));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith({ pathname: '/class/[id]', params: { id: 'cp1' } }));
    expect(api).toHaveBeenCalledWith('/academic/class-packs', {
      method: 'POST',
      body: { name: 'CSC 200 level', institution_name: 'University of Lagos', department: 'Computer Science', level: 200 },
    });
    expect(calls()).not.toContain('POST /academic/class-packs/cp1/fill'); // starts with no courses
  });

  it('who it’s for can be left empty', async () => {
    await render(<NewBubbleScreen />);
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Chess');
    await fireEvent.press(screen.getByText('Who it’s for'));
    await fireEvent.changeText(screen.getByLabelText('Department'), '');
    await fireEvent.press(screen.getByText('Any'));
    await fireEvent.press(screen.getByText('University of Lagos'));
    await fireEvent.press(screen.getByText('Leave it empty'));
    await fireEvent.press(screen.getByText('Done'));
    await fireEvent.press(screen.getByText('Make bubble'));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs', { method: 'POST', body: { name: 'Chess' } }));
  });

  it('keeps the name when it didn’t work', async () => {
    api.mockRejectedValue(new Error('Choose different words.'));
    await render(<NewBubbleScreen />);
    await fireEvent.changeText(screen.getByLabelText('Name'), 'Bad');
    await fireEvent.press(screen.getByText('Make bubble'));
    expect(await screen.findByText('Choose different words.')).toBeTruthy();
    expect(screen.getByDisplayValue('Bad')).toBeTruthy();
  });
});

describe('a bubble of mine', () => {
  it('shares its link straight away, even empty', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    packs = [{ ...mine, courses: [] }];
    await render(<BubbleScreen />);
    await fireEvent.press(await screen.findByText('Share link'));
    const { message } = share.mock.calls[0][0] as { message: string };
    expect(message).toContain('https://app.zurilearn.com/c/AB23CD45');
    expect(message).toContain('Add it now, and your phone tells you when notes come');
    expect(bubbleMessage(mine)).toContain('CSC 200 level is on Zuri: 2 courses, timetable.');
  });

  it('adds and removes one course at a time', async () => {
    packs = [mine];
    await render(<BubbleScreen />);
    await fireEvent.press(await screen.findByLabelText('Courses, Add or remove'));
    expect(screen.getByLabelText('Remove CSC 201')).toBeTruthy();
    expect(screen.getByLabelText('Remove MTH 201')).toBeTruthy(); // in the bubble, not one of mine
    await fireEvent.press(screen.getByLabelText('Add PHY 201'));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs/cp1/fill', { method: 'POST', body: { course_ids: ['sc3'] } }));
    await waitFor(() => expect(screen.getByLabelText('Remove CSC 201')).toBeEnabled());
    await fireEvent.press(screen.getByLabelText('Remove CSC 201'));
    await waitFor(() => expect(calls()).toContain('DELETE /academic/class-packs/cp1/courses/p1'));
  });

  it('adds a course that is typed in, and waits for one Zuri doesn’t have yet', async () => {
    mockCourses = [{ id: 'l9', code: 'NEW 101', title: 'New' }];
    packs = [mine];
    await render(<BubbleScreen />);
    await fireEvent.press(await screen.findByLabelText('Courses, Add or remove'));
    expect(screen.getByText('Still saving to Zuri')).toBeTruthy();
    expect(mockSync).toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Type another course'));
    await fireEvent.changeText(screen.getByLabelText('Code'), 'GST 101');
    await fireEvent.press(screen.getByText('Add course'));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs/cp1/courses', { method: 'POST', body: { code: 'GST 101', title: '' } }));
  });

  it('takes one of my files with no course, never past questions', async () => {
    packs = [{ ...mine, courses: [] }];
    await render(<BubbleScreen />);
    await fireEvent.press(await screen.findByText('Add from your Zuri files'));
    expect(screen.queryByText('Old exam')).toBeNull();
    expect(screen.queryByText('Still uploading')).toBeNull();
    await fireEvent.press(screen.getByText('Week 1'));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs/cp1/files', { method: 'POST', body: { material_id: 'm1' } }));
  });

  it('can be renamed, have its link turned off, and be deleted', async () => {
    packs = [mine];
    await render(<BubbleScreen />);
    await fireEvent.press(await screen.findByText('More'));
    await fireEvent.press(screen.getByText('Rename'));
    await fireEvent.changeText(screen.getByLabelText('Name'), 'CSC 24');
    await fireEvent.press(screen.getByText('Save'));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs/cp1', { method: 'PUT', body: { name: 'CSC 24' } }));
    await fireEvent.press(screen.getByText('More'));
    await fireEvent.press(screen.getByText('Turn the link off'));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs/cp1', { method: 'PUT', body: { link_off: true } }));
    await fireEvent.press(screen.getByText('More'));
    await fireEvent.press(screen.getByText('Delete this bubble'));
    expect(calls()).not.toContain('DELETE /academic/class-packs/cp1');
    await sayYes();
    await waitFor(() => expect(calls()).toContain('DELETE /academic/class-packs/cp1'));
  });

  it('paused or with its link off: no link to share', async () => {
    packs = [{ ...mine, status: 'paused' }];
    const view = await render(<BubbleScreen />);
    expect(await screen.findByText(/Paused while Zuri looks at a report/)).toBeTruthy();
    for (const gone of ['Share link', 'Add a file', 'Courses']) expect(screen.queryByText(gone)).toBeNull();
    await view.unmount();
    packs = [{ ...mine, link_off: true }];
    await render(<BubbleScreen />);
    expect(await screen.findByText(/Its link is off/)).toBeTruthy();
    expect(screen.queryByText('Share link')).toBeNull();
  });
});

describe('somebody else’s bubble', () => {
  it('opens files and reports one, but changes nothing', async () => {
    packs = [{ ...theirs, files: [file] }];
    await render(<BubbleScreen />);
    expect(await screen.findByText('By Ada Obi')).toBeTruthy();
    for (const gone of ['Add a file', 'Courses', 'People']) expect(screen.queryByText(gone)).toBeNull();
    await fireEvent.press(screen.getByText('Exam AOC'));
    expect(screen.queryByText('Remove from the bubble')).toBeNull();
    await fireEvent.press(screen.getByText('Report this file'));
    await fireEvent.changeText(screen.getByLabelText('What’s wrong?'), 'Not ours');
    await fireEvent.press(screen.getByText('Send report'));
    await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs/cp1/files/f1/report', { method: 'POST', body: { reason: 'Not ours' } }));
  });

  it('can be reported, left, and its owner blocked', async () => {
    packs = [theirs];
    await render(<BubbleScreen />);
    await fireEvent.press(await screen.findByText('More'));
    await fireEvent.press(screen.getByText('Block Ada Obi'));
    await sayYes();
    await waitFor(() => expect(calls()).toContain('POST /academic/contacts/u9/block'));
    await fireEvent.press(screen.getByText('More'));
    await fireEvent.press(screen.getByText('Leave'));
    await sayYes();
    await waitFor(() => expect(calls()).toContain('POST /academic/class-packs/cp1/leave'));
    await fireEvent.press(screen.getByText('More'));
    await fireEvent.press(screen.getByText('Report this bubble'));
    await fireEvent.changeText(screen.getByLabelText('What’s wrong?'), 'Spam');
    api.mockRejectedValueOnce(new Error('You’re offline'));
    await fireEvent.press(screen.getByText('Send report'));
    expect(await screen.findByText('You’re offline')).toBeTruthy();
    expect(screen.getByDisplayValue('Spam')).toBeTruthy(); // what they typed stays
  });

  it('says when it is gone', async () => {
    await render(<BubbleScreen />);
    expect(await screen.findByText('This bubble is gone')).toBeTruthy();
  });
});

describe('the list', () => {
  it('shows mine and theirs, and the last list while offline', async () => {
    packs = [mine, { ...theirs, id: 'cp2', name: 'Law', courses: [] }];
    const view = await render(<BubblesScreen />);
    expect(await screen.findByText('Yours · 2 courses, timetable')).toBeTruthy();
    expect(screen.getByText('By Ada Obi · Nothing in it yet')).toBeTruthy();
    await view.unmount();
    mockOnline = false;
    await render(<BubblesScreen />);
    expect(await screen.findByText('Law')).toBeTruthy();
  });

  it('empty, failed and offline each say what to do', async () => {
    let view = await render(<BubblesScreen />);
    await fireEvent.press(await screen.findByText('Make a bubble'));
    expect(router.push).toHaveBeenCalledWith('/class/new');
    await view.unmount();
    await AsyncStorage.clear();
    api.mockRejectedValue(new Error('x'));
    view = await render(<BubblesScreen />);
    expect(await screen.findByText('Your bubbles didn’t load')).toBeTruthy();
    await view.unmount();
    mockOnline = false;
    await render(<BubblesScreen />);
    expect(await screen.findByText('You’re offline')).toBeTruthy();
  });
});

it('Zuri sees what was said about a reported bubble and opens it again', async () => {
  api.mockResolvedValue({ packs: [{ ...mine, status: 'paused', reps: [], courses: 2, files: 1, members: 3, reports: [{ reason: 'Rude', file: null, created_at: '' }] }] });
  await render(<BubbleReviewScreen />);
  await fireEvent.press(await screen.findByText('Paused: waiting for you · 1 report · 3 in'));
  expect(screen.getByText('Rude')).toBeTruthy();
  await fireEvent.press(screen.getByText('Open it again'));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/class-packs/cp1/decide', { method: 'POST', body: { approve: true } }));
});
