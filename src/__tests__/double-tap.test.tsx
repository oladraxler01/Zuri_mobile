/** A slow phone shows nothing for a moment after a tap, so people tap again. That must never do a thing twice. */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Button, ThemeProvider } from '@/theme';
import { onePagePerTap } from '@/utils/one-page-per-tap';

const mockWent: string[] = [];
jest.mock('expo-router', () => ({
  router: { push: (h: unknown) => mockWent.push(`push ${JSON.stringify(h)}`), replace: (h: unknown) => mockWent.push(`replace ${JSON.stringify(h)}`) },
}));

let now = 1_000_000;
beforeEach(() => {
  now += 10_000;
  jest.spyOn(Date, 'now').mockImplementation(() => now);
});
afterEach(() => jest.restoreAllMocks());

it('Save pressed twice quickly saves once, and works again after', async () => {
  const save = jest.fn();
  await render(
    <ThemeProvider>
      <Button label="Save" onPress={save} />
    </ThemeProvider>
  );
  await fireEvent.press(screen.getByText('Save'));
  now += 120;
  await fireEvent.press(screen.getByText('Save'));
  expect(save).toHaveBeenCalledTimes(1);
  now += 500;
  await fireEvent.press(screen.getByText('Save'));
  expect(save).toHaveBeenCalledTimes(2);
});

it('the same page opens once for a double tap; another page, or the same one later, still opens', () => {
  onePagePerTap();
  router.push('/course/a' as never);
  now += 100;
  router.push('/course/a' as never);
  router.push('/course/b' as never);
  now += 1000;
  router.push('/course/b' as never);
  router.replace('/course/b' as never);
  router.replace('/course/b' as never);
  expect(mockWent).toEqual(['push "/course/a"', 'push "/course/b"', 'push "/course/b"', 'replace "/course/b"', 'replace "/course/b"']);
});
