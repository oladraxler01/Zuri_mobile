/** The back button, on the real navigation: once, twice, 34 times, and impatient taps. */
import React from 'react';
import { BackHandler, Pressable, Text } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { leaveLayer } from '@/components/layers';
import { sameParams } from '@/utils/same-params';

jest.setTimeout(30000);
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const Page = ({ name }: { name: string }) => {
  const p = useLocalSearchParams<{ lectureId?: string }>();
  return (
    <>
      <Text>{`${name}${p.lectureId ?? ''}`}</Text>
      <Pressable accessibilityLabel={`Close ${name}`} onPress={() => leaveLayer('/')} />
    </>
  );
};
const app = {
  _layout: () => (
    <Stack>
      <Stack.Screen name="index" />
      <Stack.Screen name="lecture" />
      <Stack.Screen name="ask" dangerouslySingular={sameParams} />
      <Stack.Screen name="voice" dangerouslySingular={sameParams} />
    </Stack>
  ),
  index: () => <Page name="Home" />,
  lecture: () => <Page name="Lecture" />,
  ask: () => <Page name="Ask" />,
  voice: () => <Page name="Voice" />,
};
const go = (href: string) => act(async () => router.push(href as never));
const handlers = new Set<() => boolean | null | undefined>();
/** The phone's own back button. False when nothing in the app takes it: Android then leaves the app. */
const back = async () => {
  let taken = false;
  await act(async () => {
    taken = [...handlers].reverse().some((h) => h());
  });
  return taken;
};
beforeEach(() => {
  handlers.clear();
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_, h) => {
    handlers.add(h as () => boolean);
    return { remove: () => handlers.delete(h as () => boolean) };
  });
});

it('goes back one screen at a time, and leaves the app only from Home', async () => {
  const view = await renderRouter(app, { initialUrl: '/' });
  await go('/lecture');
  await go('/ask?lectureId=1');
  await go('/voice');
  expect(screen).toHavePathname('/voice');
  const seen: string[] = [];
  let left = 0;
  for (let i = 0; i < 34; i++) {
    if (!(await back())) left++;
    seen.push(view.getPathname());
  }
  expect(seen.slice(0, 4)).toEqual(['/ask', '/lecture', '/', '/']);
  expect(new Set(seen.slice(2))).toEqual(new Set(['/'])); // never lost, never a blank screen
  expect(left).toBe(31);
});

it('opens one chat when Ask is tapped twice, and a separate one for another lecture', async () => {
  await renderRouter(app, { initialUrl: '/' });
  await go('/ask');
  await go('/ask');
  await back();
  expect(screen).toHavePathname('/');
  await go('/ask?lectureId=1');
  await go('/ask?lectureId=2');
  await back();
  expect(screen).toHavePathnameWithParams('/ask?lectureId=1');
});

it('closes one screen when Close is tapped twice', async () => {
  await renderRouter(app, { initialUrl: '/' });
  await go('/lecture');
  await go('/ask');
  const close = screen.getByLabelText('Close Ask');
  await act(async () => {
    fireEvent.press(close);
    fireEvent.press(close);
  });
  expect(screen).toHavePathname('/lecture');
});
