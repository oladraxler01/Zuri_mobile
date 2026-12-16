/** Nothing goes to an AI company until the person has been told who gets it and said yes. */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AIPermission } from '@/components/ai-permission';
import { STORAGE_KEYS } from '@/utils/storage';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));
const mockSignOut = jest.fn();
let mockUser: { id: string } | null = null;
jest.mock('@/context/session-context', () => ({
  useSession: () => ({ user: mockUser, hydrated: true, signOut: mockSignOut }),
}));

const TITLE = 'Can Zuri use AI with your study material?';

beforeEach(async () => {
  jest.clearAllMocks();
  mockUser = { id: 'a' };
  await AsyncStorage.clear();
});

it('says what is sent and to whom, and remembers a yes', async () => {
  await render(<AIPermission />);
  await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
  expect(screen.getByText(/OpenRouter.*Google, OpenAI and Anthropic/)).toBeTruthy();
  expect(screen.getByText(/lecture recordings and transcripts/)).toBeTruthy();

  await fireEvent.press(screen.getByText('Allow and continue'));
  await waitFor(() => expect(screen.queryByText(TITLE)).toBeNull());
  await waitFor(async () =>
    expect(JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.aiPermission)) ?? '{}')).toHaveProperty('a')
  );
});

it('signs out on a no, without saving a yes', async () => {
  await render(<AIPermission />);
  await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
  await fireEvent.press(screen.getByText('Don’t allow, sign out'));
  expect(mockSignOut).toHaveBeenCalled();
  expect(mockReplace).toHaveBeenCalledWith('/onboarding/welcome');
  expect(await AsyncStorage.getItem(STORAGE_KEYS.aiPermission)).toBeNull();
});

it('asks each account separately', async () => {
  await AsyncStorage.setItem(STORAGE_KEYS.aiPermission, JSON.stringify({ a: '2026-12-16' }));
  mockUser = { id: 'b' };
  await render(<AIPermission />);
  await waitFor(() => expect(screen.getByText(TITLE)).toBeTruthy());
});

it('stays out of the way when signed out', async () => {
  mockUser = null;
  await render(<AIPermission />);
  expect(screen.queryByText(TITLE)).toBeNull();
});
