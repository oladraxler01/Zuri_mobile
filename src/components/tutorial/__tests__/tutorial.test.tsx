import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';

jest.setTimeout(20_000); // the first render of a sheet is slow on a cold machine

const mockPush = jest.fn();
const mockStore: Record<string, unknown> = {};
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/utils/storage', () => ({
  loadJSON: async (k: string) => mockStore[k],
  saveJSON: (k: string, v: unknown) => {
    mockStore[k] = v;
  },
  removeKey: (k: string) => {
    delete mockStore[k];
  },
}));

import { TUTORIAL_STEPS } from '../steps';
import { Tutorial, TutorialWhenDue } from '../tutorial';
import { closeTutorial, openTutorial, requestTutorial } from '../tutorial-store';

const show = async () => {
  await render(<Tutorial role="lecturer" />);
  await act(async () => {});
};

afterEach(async () => {
  await act(async () => closeTutorial());
  Object.keys(mockStore).forEach((k) => delete mockStore[k]);
  mockPush.mockClear();
});

describe('tutorial', () => {
  it('every step opens a screen that exists', () => {
    for (const step of TUTORIAL_STEPS.lecturer) {
      const fs = jest.requireActual('fs');
      const base = `src/app${step.href}`;
      expect([`${base}.tsx`, `${base}/index.tsx`].some((f) => fs.existsSync(f))).toBe(true);
    }
  });

  it('stays closed for accounts that did not just sign up', async () => {
    requestTutorial('someone-else');
    await show();
    expect(screen.queryByText('Step 1 of 3')).toBeNull();
    requestTutorial('u1'); // clears the other account's request for the next test
    await act(async () => {});
  });

  it('opens once for a new account, and Skip closes it for good', async () => {
    requestTutorial('u1');
    await show();
    expect(screen.getByText('Step 1 of 3')).toBeTruthy();
    expect(mockStore).toEqual({});
    await fireEvent.press(screen.getByText('Skip'));
    expect(screen.queryByText('Step 1 of 3')).toBeNull();
  });

  it('walks to the end, and a step button goes to its screen', async () => {
    await show();
    await act(async () => openTutorial());
    await fireEvent.press(screen.getByText('Next'));
    expect(screen.getByText('Step 2 of 3')).toBeTruthy();
    await fireEvent.press(screen.getByText('Open Tools'));
    expect(mockPush).toHaveBeenCalledWith('/lecturer/tools');
    expect(screen.queryByText('Step 2 of 3')).toBeNull();
  });

  it('opens the student tutorial once, for a new account', async () => {
    requestTutorial('u1');
    await render(<TutorialWhenDue />);
    await act(async () => {});
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/tutorial');
    expect(mockStore).toEqual({});
  });
});
