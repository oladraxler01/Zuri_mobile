/** A link someone has before they have an account. */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import InviteScreen from '@/app/i/[code]';
import WelcomeScreen from '@/app/onboarding/welcome';
import { takeInviteLink } from '@/services/people-api';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ code: 'XY12' }),
}));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ user: null }) }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
const mockClipboard = jest.fn();
jest.mock('expo-clipboard', () => ({ getStringAsync: () => mockClipboard() }));

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

it('the first screen opens a link before asking for an account', async () => {
  mockClipboard.mockResolvedValue('CSC is on Zuri https://app.zurilearn.com/c/AB23CD45');
  await render(<WelcomeScreen />);
  await fireEvent.press(screen.getByText('I have a link'));
  await fireEvent.press(screen.getByText('Paste'));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/c/AB23CD45'));
});

it('an invite waits for the sign-up, then opens once', async () => {
  await render(<InviteScreen />);
  await fireEvent.press(screen.getByText('Continue'));
  await waitFor(() => expect(router.push).toHaveBeenCalledWith('/onboarding/welcome'));
  expect(await takeInviteLink()).toBe('XY12');
  expect(await takeInviteLink()).toBeNull();
});
