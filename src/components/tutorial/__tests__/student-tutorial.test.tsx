/** The student tutorial: every scene is done by the student, and nothing real happens. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import TutorialScreen from '@/app/tutorial';
import { SAMPLE, SCENES } from '../sample';

jest.setTimeout(20_000);
const mockRouter = { back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
let mockStill = false;
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
}));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('react-native-reanimated', () => {
  const chain: Record<string, unknown> = {};
  for (const k of ['delay', 'duration', 'reduceMotion']) chain[k] = () => chain;
  const same = (v: unknown) => v;
  return {
    __esModule: true,
    default: { View: jest.requireActual('react-native').View },
    FadeInDown: chain,
    ReduceMotion: { System: 'system' },
    useSharedValue: (v: number) => jest.requireActual('react').useRef({ value: v }).current,
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => mockStill,
    withRepeat: same,
    withTiming: same,
    withSpring: same,
    withSequence: (...v: unknown[]) => v[v.length - 1],
    withDelay: (_: number, v: unknown) => v,
    cancelAnimation: () => {},
    Easing: { inOut: same, out: same, quad: 0, cubic: 0, linear: 0 },
  };
});

const wait = (ms: number) => act(async () => jest.advanceTimersByTime(ms));
const next = () => fireEvent.press(screen.getByText('Next'));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockStill = false;
});
afterEach(() => jest.useRealTimers());

const play = async () => {
  await render(<TutorialScreen />);
  await fireEvent.press(screen.getByLabelText('Record the sample'));
  await wait(1000);
  expect(screen.queryByText('Next')).toBeNull(); // only stopping it moves on
  await fireEvent.press(screen.getByLabelText('Stop the sample'));

  await wait(1500);
  expect(screen.queryByText('Next')).toBeNull();
  await fireEvent.press(screen.getByText(SAMPLE.ideas[1]));
  expect(screen.getByText(SAMPLE.heard[1])).toBeTruthy();
  await next();

  await fireEvent.press(screen.getByText(SAMPLE.questions[0]));
  for (let i = 0; i < 40; i++) await wait(100);
  expect(screen.getByLabelText(SAMPLE.answers[0])).toBeTruthy();
  expect(screen.getByText(SAMPLE.heard[SAMPLE.from[0]])).toBeTruthy();
  await next();
};

it('is played from recording to the first real lecture', async () => {
  await play();
  // The wrong way says why and stays put.
  await fireEvent(screen.getByTestId('search-tree'), 'layout', { nativeEvent: { layout: { width: 320 } } });
  await fireEvent.press(screen.getByLabelText('Go to 12'));
  expect(screen.getByText(/6 is smaller than 8/)).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Go to 4'));
  expect(screen.queryByText('Next')).toBeNull();
  await fireEvent.press(screen.getByLabelText('Go to 6'));
  await next();

  await fireEvent.press(screen.getByText(SAMPLE.reminder.title));
  expect(screen.getByText(SAMPLE.ready[0])).toBeTruthy();
  await next();

  await fireEvent.press(screen.getByText('Record a lecture'));
  expect(mockRouter.replace).toHaveBeenCalledWith({ pathname: '/lecture-recording', params: { quick: '1' } });
});

it('waits for nothing with Reduce Motion on', async () => {
  mockStill = true;
  await render(<TutorialScreen />);
  await fireEvent.press(screen.getByLabelText('Record the sample'));
  await fireEvent.press(screen.getByLabelText('Stop the sample'));
  await wait(0);
  expect(screen.getByText(SAMPLE.ideas[0])).toBeTruthy();
});

it('can be skipped or closed at any point', async () => {
  await render(<TutorialScreen />);
  expect(screen.getByLabelText(`1 of ${SCENES.length}`)).toBeTruthy();
  await fireEvent.press(screen.getByText('Skip the tour'));
  await wait(450); // a second tap straight after is ignored
  await fireEvent.press(screen.getByLabelText('Close'));
  expect(mockRouter.back).toHaveBeenCalledTimes(2);
});
