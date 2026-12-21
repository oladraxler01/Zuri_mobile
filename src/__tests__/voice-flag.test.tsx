import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { useFlag } from '@/services/feature-flags';
import VoiceScreen from '@/app/voice';

jest.mock('@/services/feature-flags', () => ({ useFlag: jest.fn() }));
// The screen's data sources aren't used when the flag is off.
for (const m of ['academic', 'conversations', 'lectures', 'materials', 'planner']) jest.mock(`@/context/${m}-context`, () => ({}));
jest.mock('@/components/voice/voice-view', () => ({ VoiceView: () => null }));
jest.mock('@/services/voice/native', () => ({ voiceAvailable: () => true }));
jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Redirect: ({ href }: any) => <Text>{`redirect:${href.pathname}`}</Text>,
    router: {},
  };
});

it('without voice_chat_v1, Talk to Zuri doesn’t open: it goes to typed Ask', async () => {
  (useFlag as jest.Mock).mockReturnValue(false);
  await render(<VoiceScreen />);
  expect(screen.getByText('redirect:/ask')).toBeTruthy();
  expect(useFlag).toHaveBeenCalledWith('voice_chat_v1');
});
