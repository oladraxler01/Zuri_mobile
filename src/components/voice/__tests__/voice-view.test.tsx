import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { VoiceView, type VoiceViewProps } from '@/components/voice/voice-view';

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
  it('shows what the student is saying while listening', async () => {
    await render(<VoiceView {...props({ heard: 'What is recursion' })} />);
    expect(screen.getByText('Listening…')).toBeTruthy();
    expect(screen.getByText('What is recursion')).toBeTruthy();
  });

  it('shows the question and Zuri’s answer while speaking, and tapping stops it', async () => {
    const p = props({
      state: 'speaking',
      question: 'What is recursion',
      answer: 'A function calling itself.',
    });
    await render(<VoiceView {...p} />);
    expect(screen.getByText('Speaking')).toBeTruthy();
    expect(screen.getByText('Tap to stop')).toBeTruthy();
    expect(screen.getByText('A function calling itself.')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText('Speaking Tap to stop'));
    expect(p.onTap).toHaveBeenCalled();
  });

  it('has End, Mute and Type instead', async () => {
    const p = props();
    await render(<VoiceView {...p} />);
    await fireEvent.press(screen.getByText('End'));
    await fireEvent.press(screen.getByText('Mute'));
    await fireEvent.press(screen.getByText('Type instead'));
    expect(p.onEnd).toHaveBeenCalled();
    expect(p.onMute).toHaveBeenCalled();
    expect(p.onType).toHaveBeenCalled();
  });

  it('shows muted and error states in plain words', async () => {
    await render(<VoiceView {...props({ muted: true })} />);
    expect(screen.getByText('Muted')).toBeTruthy();
    expect(screen.getByText('Unmute')).toBeTruthy();
    await render(
      <VoiceView
        {...props({
          state: 'error',
          message: 'You’ve used today’s AI requests.',
        })}
      />
    );
    expect(screen.getByText('Voice stopped')).toBeTruthy();
    expect(screen.getByText('You’ve used today’s AI requests.')).toBeTruthy();
  });
});
