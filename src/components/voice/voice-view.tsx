import React, { useEffect } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { LayerHeader, TextLink } from '@/components/layers';
import { Button, ForestLayer, makeStyles, Text, useTheme } from '@/theme';
import type { VoiceState } from '@/services/voice/conversation';

export interface VoiceViewProps {
  state: VoiceState;
  heard: string;
  question: string;
  answer: string;
  muted: boolean;
  message: string;
  onTap: () => void;
  onEnd: () => void;
  onMute: () => void;
  onType: () => void;
  onSettings: () => void;
}

/** The one thing to press, in each state. */
function action(p: VoiceViewProps): { label: string; press: () => void; quiet?: boolean } {
  switch (p.state) {
    case 'listening':
      return p.muted ? { label: 'Unmute', press: p.onMute } : { label: 'Mute', press: p.onMute, quiet: true };
    case 'thinking':
      return { label: 'Stop', press: p.onTap, quiet: true };
    case 'speaking':
      return { label: 'Ask something else', press: p.onTap };
    case 'error':
      return { label: 'Try again', press: p.onTap };
    default:
      return { label: 'Start', press: p.onTap };
  }
}

/** What fills the screen: the student's words, then Zuri's. */
function words(p: VoiceViewProps): { from: string; text: string } {
  if (p.state === 'error') return { from: '', text: p.message ? 'That stopped' : 'I didn’t catch that' };
  if (p.state === 'listening') return p.muted ? { from: '', text: 'You’re muted' } : { from: 'Listening', text: p.heard || 'Ask me anything about your classes' };
  if (p.answer) return { from: 'Zuri', text: p.answer };
  if (p.state === 'thinking') return { from: 'Thinking', text: p.question };
  return { from: '', text: 'Tap and talk' };
}

export function VoiceView(p: VoiceViewProps) {
  return (
    <ForestLayer>
      <VoiceBody {...p} />
    </ForestLayer>
  );
}

function VoiceBody(p: VoiceViewProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const say = words(p);
  const main = action(p);
  const live = (p.state === 'listening' && !p.muted) || p.state === 'speaking';
  const reduceMotion = useReducedMotion();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (live && !reduceMotion) {
      pulse.value = withRepeat(
        withTiming(1, {
          duration: p.state === 'speaking' ? 700 : 1300,
          easing: Easing.inOut(Easing.quad),
        }),
        -1,
        true
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 200 });
    }
  }, [live, reduceMotion, p.state, pulse]);

  const halo = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.12 }],
    opacity: 0.35 + pulse.value * 0.4,
  }));

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <LayerHeader leave="close" onLeave={p.onEnd} label={say.from} headerActions={[{ icon: 'options-outline', label: 'Voice settings', onPress: p.onSettings }]} />
      <ScrollView contentContainerStyle={styles.words}>
        <View accessibilityLiveRegion="polite">
          <Text variant={say.text.length > LONG ? 'title-2' : 'display'}>{say.text}</Text>
        </View>
        {!!p.message && (
          <Text color="text-muted" accessibilityLiveRegion="assertive">
            {p.message}
          </Text>
        )}
      </ScrollView>
      <View style={styles.ringWrap} importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.halo, live && styles.haloLive, halo]} />
        <View style={[styles.ring, live && styles.ringLive]}>
          <Ionicons name={p.state === 'listening' && p.muted ? 'mic-off' : p.state === 'speaking' ? 'volume-high' : 'mic'} size={32} color={live ? colors['on-accent'] : colors.text} />
        </View>
      </View>
      <View style={styles.footer}>
        <Button variant={main.quiet ? 'secondary' : 'primary'} label={main.label} onPress={main.press} block />
        <TextLink center label="Type instead" onPress={p.onType} />
      </View>
    </SafeAreaView>
  );
}

const RING = 88;
/** Longer than this and the words are read as text, not as a headline. */
const LONG = 120;

const useStyles = makeStyles(({ colors, space, radius }) => ({
  container: { flex: 1, backgroundColor: colors.surface },
  words: { flexGrow: 1, justifyContent: 'center', gap: space[3], padding: space[5], width: '100%', maxWidth: 680, alignSelf: 'center' },
  ringWrap: { height: RING + 48, alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: RING + 28, height: RING + 28, borderRadius: radius.full, backgroundColor: colors['surface-sunken'] },
  haloLive: { backgroundColor: colors.tint },
  ring: { width: RING, height: RING, borderRadius: radius.full, backgroundColor: colors['surface-raised'], alignItems: 'center', justifyContent: 'center' },
  ringLive: { backgroundColor: colors.accent },
  footer: { gap: space[2], paddingHorizontal: space[5], paddingTop: space[2], paddingBottom: space[4], width: '100%', maxWidth: 680, alignSelf: 'center' },
}));
