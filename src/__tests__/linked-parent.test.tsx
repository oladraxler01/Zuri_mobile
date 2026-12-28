/** While Zuri is for students only: a parent already linked can be seen and removed, and no new one added. */
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import MyParentsScreen from '@/app/profile/parents';
import SettingsHome from '@/app/settings/index';
import { getMyGuardians, unlinkGuardian } from '@/services/parent-api';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), canGoBack: () => true, back: jest.fn() } }));
jest.mock('react-native-reanimated', () => {
  const chain: Record<string, unknown> = {};
  for (const k of ['delay', 'duration', 'reduceMotion']) chain[k] = () => chain;
  return { __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeInDown: chain, ReduceMotion: { System: 'system' } };
});
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/context/session-context', () => {
  const session = { user: { id: 'u1' } };
  return { useSession: () => session };
});
jest.mock('@/services/access-api', () => ({ useAccess: () => null }));
jest.mock('@/services/parent-api', () => ({ getMyGuardians: jest.fn(), unlinkGuardian: jest.fn(() => Promise.resolve()), makeGuardianCode: jest.fn() }));
jest.mock('@/components/guardian-code', () => {
  const { Text } = jest.requireActual('react-native');
  return { GuardianCodeTile: () => <Text>new parent code</Text> };
});

const list = getMyGuardians as jest.Mock;
const ada = { id: 'g1', name: 'Ada', relation: 'mother', since: null, can_remove: true };

it('shows who follows them and lets them end it, with no way to add someone', async () => {
  list.mockResolvedValue([ada]);
  await render(<MyParentsScreen />);
  await fireEvent.press(await screen.findByLabelText('Remove Ada'));
  expect(screen.queryByText('new parent code')).toBeNull();
  await fireEvent.press(screen.getAllByText(/^(Remove|End|Stop)/).at(-1)!);
  await waitFor(() => expect(unlinkGuardian).toHaveBeenCalledWith('g1'));
});

it('is in Settings only when someone is linked', async () => {
  list.mockResolvedValue([]);
  const none = await render(<SettingsHome />);
  await waitFor(() => expect(list).toHaveBeenCalled());
  expect(screen.queryByText('Who can follow you')).toBeNull();
  await none.unmount();
  list.mockResolvedValue([ada]);
  await render(<SettingsHome />);
  expect(await screen.findByText('Who can follow you')).toBeTruthy();
});
