import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

const mockPush = jest.fn();
const mockGet = jest.fn();
const mockClose = jest.fn(async (_id: string) => undefined);
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return { router: { push: (...a: unknown[]) => mockPush(...a) }, useFocusEffect: (fn: () => void) => useEffect(fn, [fn]) };
});
jest.mock('@/context/session-context', () => ({ useSession: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/services/billing-api', () => ({
  getPlanJourney: () => mockGet(),
  closePlanMessage: (id: string) => mockClose(id),
}));

import { PlanMessageCard } from '../plan-message-card';

const message = { id: 'trial_ending:3', kind: 'trial_ending', title: '3 days of Zuri Plus left', body: 'After that you’re on Free.' };
const show = async (answer: Promise<unknown>) => {
  mockGet.mockReturnValue(answer);
  await render(<PlanMessageCard />);
  await act(async () => {});
};

beforeEach(() => jest.clearAllMocks());

describe('plan message', () => {
  it('shows the message and opens the plan screen', async () => {
    await show(Promise.resolve({ enabled: true, trial: null, can_upgrade: true, message }));
    await fireEvent.press(screen.getByText('See Zuri Plus'));
    expect(mockPush).toHaveBeenCalledWith('/billing');
  });

  it('has no buy button where Plus is not sold, and Not now closes it everywhere', async () => {
    await show(Promise.resolve({ enabled: true, trial: null, can_upgrade: false, message }));
    expect(screen.queryByText('See Zuri Plus')).toBeNull();
    await fireEvent.press(screen.getByText('Not now'));
    expect(mockClose).toHaveBeenCalledWith('trial_ending:3');
    expect(screen.queryByText(message.title)).toBeNull();
  });

  it('shows nothing when a school pays, or offline', async () => {
    await show(Promise.resolve({ enabled: true, trial: null, can_upgrade: false, message: null }));
    expect(screen.toJSON()).toBeNull();
    await show(Promise.reject(new Error('offline')));
    expect(screen.queryByText('YOUR PLAN')).toBeNull();
  });
});
