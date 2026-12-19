/** Reporting and blocking people in course groups (Google Play and App Store rules for shared content). */
import React from 'react';
import { Alert } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import SharedItemScreen from '@/app/shared/[id]';
import { PersonSheet } from '@/components/sharing/person-sheet';
import { apiRequest } from '@/services/api-client';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({ router: { back: () => mockBack(), push: jest.fn() }, useLocalSearchParams: () => ({ id: 'sh_1' }) }));
jest.mock('expo-audio', () => ({ useAudioPlayer: jest.fn(), useAudioPlayerStatus: jest.fn() }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('@/components/dashboard', () => ({
  ScreenShell: ({ children }: { children: React.ReactNode }) => jest.requireActual('react').createElement(jest.requireActual('react-native').View, null, children),
}));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn() }));

const api = apiRequest as jest.Mock;
const ada = { user_id: 'u_ada', username: 'ada', name: 'Ada Obi' };
const item = (over: object) => ({
  id: 'sh_1', kind: 'notes', ref_type: 'inline', title: 'Week 3', note: null, official: false, course: null,
  to_contact: true, from: ada, mine: false, can_remove: false, created_at: '2026-12-01T10:00:00Z', payload: { sections: [] }, ...over,
});
/** Press a button of the last alert. */
const answer = async (label: string) => {
  const buttons = (Alert.alert as jest.Mock).mock.calls.at(-1)[2] as { text: string; onPress?: () => void }[];
  await act(async () => void buttons.find((b) => b.text === label)!.onPress?.());
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  api.mockResolvedValue({});
});

it('reports a person with a reason', async () => {
  const onClose = jest.fn();
  await render(<PersonSheet target={{ person: ada }} onClose={onClose} onChanged={jest.fn()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Report' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
  expect(api).not.toHaveBeenCalled();
  await fireEvent.changeText(screen.getByLabelText('What’s wrong?'), ' Harassing me ');
  await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(api).toHaveBeenCalledWith('/academic/people/u_ada/report', { method: 'POST', body: { reason: 'Harassing me' } });
});

it('blocks only after confirming, and offers Unblock for someone blocked', async () => {
  const onChanged = jest.fn();
  const { rerender } = await render(<PersonSheet target={{ person: ada }} onClose={jest.fn()} onChanged={onChanged} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Block' }));
  expect(api).not.toHaveBeenCalled();
  await answer('Block');
  expect(api).toHaveBeenCalledWith('/academic/contacts/u_ada/block', { method: 'POST' });
  expect(onChanged).toHaveBeenCalledTimes(1);

  await rerender(<PersonSheet target={{ person: ada, blocked: true }} onClose={jest.fn()} onChanged={onChanged} />);
  expect(screen.queryByRole('button', { name: 'Block' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Unblock' }));
  await waitFor(() => expect(api).toHaveBeenCalledWith('/academic/contacts/u_ada', { method: 'DELETE' }));
});

it('keeps the sheet open and says why when a report fails', async () => {
  api.mockRejectedValue(new Error('Too many reports today.'));
  const onClose = jest.fn();
  await render(<PersonSheet target={{ person: ada }} onClose={onClose} onChanged={jest.fn()} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Report' }));
  await fireEvent.changeText(screen.getByLabelText('What’s wrong?'), 'Spam');
  await fireEvent.press(screen.getByRole('button', { name: 'Send report' }));
  expect(await screen.findByText('Too many reports today.')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});

it('something sent directly can be reported, and its sender blocked', async () => {
  api.mockResolvedValue(item({}));
  await render(<SharedItemScreen />);
  expect(await screen.findByText('Report this post')).toBeTruthy();
  await fireEvent.press(screen.getByText('Report or block Ada Obi'));
  await fireEvent.press(screen.getByRole('button', { name: 'Block' }));
  await answer('Block');
  expect(api).toHaveBeenCalledWith('/academic/contacts/u_ada/block', { method: 'POST' });
  expect(mockBack).toHaveBeenCalled();
});

it('your own post has nothing to report', async () => {
  api.mockResolvedValue(item({ mine: true, can_remove: true }));
  await render(<SharedItemScreen />);
  expect(await screen.findByText('Remove')).toBeTruthy();
  expect(screen.queryByText(/Report/)).toBeNull();
});
