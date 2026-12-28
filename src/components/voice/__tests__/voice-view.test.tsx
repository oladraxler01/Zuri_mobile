import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { VoiceView, type VoiceViewProps } from '@/components/voice/voice-view';

jest.mock('expo-router', () => ({ router: {} }));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAwareScrollView: 'ScrollView' }));
jest.mock('react-native-reanimated', () => {
  const RN = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View: RN.View },
    useSharedValue: (v: number) => ({ value: v }),
    useAnimatedStyle: () => ({}),
    useReducedMotion: () => false,
    withRepeat: (v: unknown) => v,
    withTiming: (v: unknown) => v,
    cancelAnimation: () => {},
    Easing: { inOut: () => () => 0, quad: () => 0 },
  };
});

const props = (over: Partial<VoiceViewProps> = {}): VoiceViewProps => ({
  state: 'listening',
  heard: '',
  question: '',
  answer: '',
  muted: false,
  message: '',
  onTap: jest.fn(),
  onEnd: jest.fn(),
  onMute: jest.fn(),
  onType: jest.fn(),
  onSettings: jest.fn(),
  ...over,
});

describe('VoiceView', () => {
  it('fills the screen with what the student is saying', async () => {
    await render(<VoiceView {...props({ heard: 'What is recursion' })} />);
    expect(screen.getByText('Listening')).toBeTruthy();
    expect(screen.getByText('What is recursion')).toBeTruthy();
  });

  it('shows Zuri’s answer while speaking, and one tap moves on', async () => {
    const p = props({ state: 'speaking', question: 'What is recursion', answer: 'A function calling itself.' });
    await render(<VoiceView {...p} />);
    expect(screen.getByText('A function calling itself.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Ask something else'));
    expect(p.onTap).toHaveBeenCalled();
  });

  it('can be closed, muted, or swapped for typing', async () => {
    const p = props();
    await render(<VoiceView {...p} />);
    await fireEvent.press(screen.getByLabelText('Close'));
    await fireEvent.press(screen.getByText('Mute'));
    await fireEvent.press(screen.getByText('Type instead'));
    expect(p.onEnd).toHaveBeenCalled();
    expect(p.onMute).toHaveBeenCalled();
    expect(p.onType).toHaveBeenCalled();
  });

  it('says it is muted, and why it stopped, in plain words', async () => {
    const { unmount } = await render(<VoiceView {...props({ muted: true })} />);
    expect(screen.getByText('You’re muted')).toBeTruthy();
    expect(screen.getByText('Unmute')).toBeTruthy();
    await unmount();
    const p = props({ state: 'error', message: 'You’ve used today’s AI requests.' });
    await render(<VoiceView {...p} />);
    expect(screen.getByText('You’ve used today’s AI requests.')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(p.onTap).toHaveBeenCalled();
  });
});
