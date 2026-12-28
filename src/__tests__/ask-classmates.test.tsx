/** Ask classmates, on: what's asked of the server, opening files, and reporting or blocking people. */
import React from 'react';
import { Linking } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import ClassmateRequestScreen from '@/app/classmates/[id]';
import ClassmatesLayout from '@/app/classmates/_layout';
import StudyWithOthersScreen from '@/app/you/others';
import { FEATURES } from '@/constants/features';
import { ApiError, apiRequest } from '@/services/api-client';
import { createRequest } from '@/services/classmates-api';

let mockOn = true;
let mockLoaded: Promise<unknown> = Promise.resolve({});
const mockAsk = jest.fn();
jest.mock('expo-router', () => {
  const { Text: T } = jest.requireActual('react-native');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
    useLocalSearchParams: () => ({ id: 'cmr_1' }),
    useFocusEffect: () => undefined,
    Redirect: ({ href }: { href: string }) => <T>{`go:${href}`}</T>,
    Stack: () => <T>classmates screens</T>,
  };
});
jest.mock('@/services/feature-flags', () => ({ useFlag: () => mockOn, loadFlags: () => mockLoaded }));
jest.mock('@/services/ask-first', () => ({ askFirst: (...a: unknown[]) => mockAsk(...a) }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ lectures: [] }) }));
jest.mock('@/context/materials-context', () => ({ useMaterials: () => ({ materials: [] }) }));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn() }));

jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const api = apiRequest as jest.Mock;
const card = (id: string, first_name: string) => ({ user_id: id, username: null, first_name });
const request = (over: object) => ({
  id: 'cmr_1', course_code: 'CSC 301', kind: 'past_questions', message: 'Any past questions?', status: 'open', topic: null,
  requester: { ...card('u-ada', 'Ada'), department: 'Computer Science', academic_level: '300 level' },
  is_mine: false, share_count: 0, i_shared: false, expires_at: '2027-01-04T10:00:00Z', created_at: '2026-12-28T10:00:00Z', ...over,
});
const share = {
  id: 'cms_1', share_type: 'material', sharer: card('u-bola', 'Bola'), material: { id: 'm2', title: 'CSC 301 past questions' }, content: null,
  thanked: false, created_at: '2026-12-28T11:00:00Z',
};
const calls = () => api.mock.calls.map(([path, o]) => `${o?.method ?? 'GET'} ${path}`);
const serve = (req: object) =>
  api.mockImplementation(async (path: string) => {
    if (path === '/academic/classmates/requests/cmr_1') return { data: req };
    if (path === '/materials/m2/presign') return { data: { url: 'https://files.test/m2' } };
    return { data: {} };
  });
const buttons = (title: string) => mockAsk.mock.calls.find(([t]) => t === title)![2] as { text: string; onPress?: () => void }[];

beforeEach(() => {
  jest.clearAllMocks();
  mockOn = true;
  mockLoaded = Promise.resolve({});
});

it('is on, with a way in, only when the server says so', async () => {
  expect(FEATURES).toMatchObject({ classmates: true, materialSharing: false });
  const view = await render(<StudyWithOthersScreen />);
  expect(screen.getByText('Ask classmates')).toBeTruthy();
  mockOn = false;
  await view.rerender(<StudyWithOthersScreen />);
  expect(screen.queryByText('Ask classmates')).toBeNull();
});

it('opened from a notification, waits to hear whether it is on before leaving', async () => {
  mockOn = false;
  let answer!: (v: unknown) => void;
  mockLoaded = new Promise((r) => { answer = r; });
  await render(<ClassmatesLayout />);
  expect(screen.queryByText('go:/')).toBeNull();
  await act(async () => answer({}));
  expect(screen.getByText('go:/')).toBeTruthy();
});

it('opens a file a classmate shared', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  serve(request({ is_mine: true, share_count: 1, shares: [share] }));
  await render(<ClassmateRequestScreen />);
  await fireEvent.press(await screen.findByText('Open the file'));
  await waitFor(() => expect(open).toHaveBeenCalledWith('https://files.test/m2'));
});

it('what was shared can be reported, and the person blocked', async () => {
  serve(request({ is_mine: true, share_count: 1, shares: [share] }));
  await render(<ClassmateRequestScreen />);
  await fireEvent.press(await screen.findByText('Report or block'));
  await fireEvent.press(screen.getByText('Report what they shared'));
  await act(async () => buttons('Report this?').find((b) => b.text === 'Inappropriate')!.onPress!());
  expect(api).toHaveBeenCalledWith('/academic/classmates/shares/cms_1/report', { method: 'POST', body: { reason: 'Inappropriate' } });

  await fireEvent.press(await screen.findByText('Report or block'));
  await fireEvent.press(screen.getByText('Block'));
  await act(async () => buttons('Block Bola?').find((b) => b.text === 'Block')!.onPress!());
  expect(calls()).toContain('POST /academic/contacts/u-bola/block');
});

it('someone asking can be reported or blocked too', async () => {
  serve(request({}));
  await render(<ClassmateRequestScreen />);
  await fireEvent.press(await screen.findByText('Report or block Ada'));
  await fireEvent.press(screen.getByText('Block'));
  await act(async () => buttons('Block Ada?').find((b) => b.text === 'Block')!.onPress!());
  expect(calls()).toContain('POST /academic/contacts/u-ada/block');
});

it('says what to do when Zuri doesn’t know your class, and passes on the server’s limits', async () => {
  const ask = { course_code: 'CSC 301', kind: 'other' as const, message: 'Please help' };
  api.mockRejectedValueOnce(new ApiError('server', 'x', { status: 409, body: { detail: { code: 'NO_COHORT', message: 'x' } } }));
  await expect(createRequest(ask)).rejects.toThrow(/Add your school, department and level/);
  api.mockRejectedValueOnce(new ApiError('server', 'You’ve asked 5 times today.', { status: 429 }));
  await expect(createRequest(ask)).rejects.toThrow('You’ve asked 5 times today.');
});
