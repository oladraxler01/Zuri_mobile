/** Which school's words the app shows, from GET /users/me/memberships. */
import React from 'react';
import { Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import { SchoolWordsProvider } from '@/components/school-words-provider';
import { useSchoolWords } from '@/context/school-words-context';
import { listMemberships } from '@/services/membership-api';

let mockSession: { user: { id: string } | null; role: string | null } = { user: { id: 'u1' }, role: 'lecturer' };
let mockOnline = true;
jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));
jest.mock('@/context/session-context', () => ({ useSession: () => mockSession }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('@/services/membership-api', () => ({ listMemberships: jest.fn() }));
let mockAccess: object | null = null;
jest.mock('@/services/access-api', () => ({ ...jest.requireActual('@/services/access-api'), useAccess: () => mockAccess }));
const list = listMemberships as jest.Mock;

const member = (over: object = {}) => ({ role: 'lecturer', status: 'active', institution_id: 's1', is_default: true, ...over });
const Word = () => <Text>{useSchoolWords().teacher}</Text>;
const tree = (
  <SchoolWordsProvider>
    <Word />
  </SchoolWordsProvider>
);
const settle = () => act(async () => void (await new Promise((r) => setTimeout(r, 10))));

beforeEach(async () => {
  await AsyncStorage.clear();
  mockSession = { user: { id: 'u1' }, role: 'lecturer' };
  mockOnline = true;
  mockAccess = null;
  list.mockReset();
});

it('a secondary school switches the words, and they stay offline', async () => {
  list.mockResolvedValue([member({ institution_kind: 'secondary' })]);
  const first = await render(tree);
  await waitFor(() => expect(screen.getByText('teacher')).toBeTruthy());
  await settle();
  await first.unmount();

  mockOnline = false;
  list.mockClear();
  await render(tree);
  await waitFor(() => expect(screen.getByText('teacher')).toBeTruthy());
  expect(list).not.toHaveBeenCalled();
});

it.each([undefined, 'university', 'nursery'])('institution_kind %s keeps the university words', async (institution_kind) => {
  list.mockResolvedValue([member({ institution_kind })]);
  await render(tree);
  await settle();
  expect(screen.getByText('lecturer')).toBeTruthy();
});

it('keeps the saved words when the server can’t answer, but never another account’s', async () => {
  list.mockResolvedValue([member({ institution_kind: 'secondary' })]);
  await (await render(tree)).unmount();
  await settle();
  await AsyncStorage.setItem('lexi.schoolWords.v1', JSON.stringify({ userId: 'u1', memberships: [member({ institution_kind: 'secondary' })] }));
  list.mockRejectedValue(new Error('down'));
  const mine = await render(tree);
  await waitFor(() => expect(screen.getByText('teacher')).toBeTruthy());
  await mine.unmount();

  mockSession = { user: { id: 'u2' }, role: 'lecturer' };
  await render(tree);
  await settle();
  expect(screen.getByText('lecturer')).toBeTruthy();
});

it('a principal whose school role isn’t a membership sees the school’s words, offline too', async () => {
  mockSession = { user: { id: 'u1' }, role: 'institution' };
  mockAccess = { children: 0, accounts: [{ type: 'school', institution_id: 's1', institution_kind: 'secondary', role: 'school_head', permissions: [] }] };
  list.mockResolvedValue([]);
  const first = await render(tree);
  await waitFor(() => expect(screen.getByText('teacher')).toBeTruthy());
  await settle();
  expect(screen.getByText('teacher')).toBeTruthy();
  await first.unmount();

  mockAccess = null;
  mockOnline = false;
  await render(tree);
  await waitFor(() => expect(screen.getByText('teacher')).toBeTruthy());
});
