/** The guide: what to press first, second and third, on the real buttons. */
import React from 'react';
import { BackHandler } from 'react-native';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Guide } from '@/components/guide/guide';
import { findGuideTarget, guideHome, guideTarget, readyGuide, replayGuide, type GuideStep, type Measurable } from '@/components/guide/guide-store';

const press = { upload: jest.fn(), ask: jest.fn(), practise: jest.fn() };
const view = { measureInWindow: (fn: (...b: number[]) => void) => fn(20, 600, 80, 60) } as unknown as Measurable;
const put = (...ids: GuideStep[]) => ids.forEach((id) => guideTarget(id, { view, press: press[id] }));
const settle = () => act(async () => { await jest.advanceTimersByTimeAsync(500); });
let n = 0;
const open = async (user = `u${n++}`) => {
  await render(<Guide />);
  await act(async () => { await readyGuide(user); guideHome(jest.fn()); });
  await settle();
  return user;
};

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  await AsyncStorage.clear();
  put('upload', 'ask', 'practise');
});
afterEach(() => {
  guideHome(null);
  jest.useRealTimers();
});

it('lights one button; pressing it does the real thing and moves on', async () => {
  await open();
  expect(screen.getByText('1 of 3')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Put something in' }));
  expect(press.upload).toHaveBeenCalledTimes(1);
  await settle();
  expect(screen.getByText('2 of 3')).toBeTruthy();
});

it('Next, Next, Done, and it never comes back for that account; another account gets its own', async () => {
  const me = await open();
  await fireEvent.press(screen.getByText('Next'));
  await settle();
  await fireEvent.press(screen.getByText('Next'));
  await settle();
  expect(screen.queryByText('Skip')).toBeNull();
  await fireEvent.press(screen.getByText('Done'));
  await settle();
  expect(screen.queryByText('3 of 3')).toBeNull();
  await act(async () => { await readyGuide(me); });
  await settle();
  expect(screen.queryByText(/of 3/)).toBeNull();
  await act(async () => { await readyGuide('someone-else'); });
  await settle();
  expect(screen.getByText('1 of 3')).toBeTruthy();
});

it('Skip and Android’s back button both end it; Settings brings it back', async () => {
  const back = jest.spyOn(BackHandler, 'addEventListener');
  await open();
  await fireEvent.press(screen.getByText('Skip'));
  expect(screen.queryByText(/of 3/)).toBeNull();
  await act(async () => replayGuide());
  await settle();
  expect(screen.getByText('1 of 3')).toBeTruthy();
  const pressBack = back.mock.calls.at(-1)![1] as () => boolean;
  await act(async () => { expect(pressBack()).toBe(true); });
  expect(screen.queryByText(/of 3/)).toBeNull();
});

it('passes over a button the student swapped for another, and waits while Home isn’t in front', async () => {
  guideTarget('upload', null);
  expect(findGuideTarget('upload')).toBeUndefined();
  await open();
  await settle();
  expect(screen.getByText('2 of 3')).toBeTruthy();
  await act(async () => guideHome(null));
  expect(screen.queryByText(/of 3/)).toBeNull();
});
