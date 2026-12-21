import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect } from 'expo-router';
import { VoiceView } from '@/components/voice/voice-view';
import type { VoiceState } from '@/services/voice/conversation';
import { Text, makeStyles } from '@/theme';

/** Development and preview builds set EXPO_PUBLIC_DIAGNOSTICS=1 (eas.json). */
const DIAGNOSTICS = __DEV__ || process.env.EXPO_PUBLIC_DIAGNOSTICS === '1';

type Mode = VoiceState | 'muted' | 'quota';

const QUESTION = 'What is dynamic programming, in simple terms?';
const ANSWER =
  'Dynamic programming solves a big problem by breaking it into smaller ones and saving each answer so you never work it out twice. ' +
  'In your CSC 201 notes, the Fibonacci example shows this with a table. Want me to quiz you on it?';

const SAMPLES: Record<
  Mode,
  {
    state: VoiceState;
    heard: string;
    question: string;
    answer: string;
    muted: boolean;
    message: string;
  }
> = {
  idle: {
    state: 'idle',
    heard: '',
    question: '',
    answer: '',
    muted: false,
    message: '',
  },
  listening: {
    state: 'listening',
    heard: 'What is dynamic programming in simple',
    question: '',
    answer: '',
    muted: false,
    message: '',
  },
  thinking: {
    state: 'thinking',
    heard: '',
    question: QUESTION,
    answer: '',
    muted: false,
    message: '',
  },
  speaking: {
    state: 'speaking',
    heard: '',
    question: QUESTION,
    answer: ANSWER,
    muted: false,
    message: '',
  },
  muted: {
    state: 'listening',
    heard: '',
    question: '',
    answer: '',
    muted: true,
    message: '',
  },
  error: {
    state: 'error',
    heard: '',
    question: '',
    answer: '',
    muted: false,
    message: 'Zuri needs the microphone and speech recognition. Allow them in Settings, then try again.',
  },
  quota: {
    state: 'error',
    heard: '',
    question: QUESTION,
    answer: '',
    muted: false,
    message: 'You’ve used today’s AI requests. They reset at 1:00 AM. Your notes, quizzes and flashcards still work.',
  },
};

const noop = () => {};

/** Preview of Talk to Zuri in each state (open /dev/voice). Dev and preview builds only. */
export default function VoicePreview() {
  if (!DIAGNOSTICS) return <Redirect href="/" />;
  return <Preview />;
}

function Preview() {
  const styles = useStyles();
  const [mode, setMode] = useState<Mode>('listening');
  const s = SAMPLES[mode];
  return (
    <View style={styles.container}>
      <View style={styles.bar}>
        {(Object.keys(SAMPLES) as Mode[]).map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="button" accessibilityState={{ selected: mode === m }} style={styles.tab}>
            <Text variant="caption" color={mode === m ? 'accent-text' : 'text-subtle'}>
              {m}
            </Text>
          </Pressable>
        ))}
      </View>
      <VoiceView {...s} onTap={noop} onEnd={noop} onMute={noop} onType={noop} onSettings={noop} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space[1],
    paddingHorizontal: t.space[4],
    paddingTop: t.space[2],
  },
  tab: {
    minHeight: t.size['touch-target'],
    justifyContent: 'center',
    paddingHorizontal: t.space[2],
  },
}));
