import React, { useEffect } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Button, Text, makeStyles, useTheme } from '@/theme';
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

/** What the ring says, and what tapping it does. */
export function stateWords(
  state: VoiceState,
  muted: boolean
): {
  title: string;
  hint: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
} {
  if (state === 'listening' && muted) return { title: 'Muted', hint: 'Unmute to talk', icon: 'mic-off' };
  switch (state) {
    case 'listening':
      return {
        title: 'Listening…',
        hint: 'Ask Zuri anything about your classes',
        icon: 'mic',
      };
    case 'thinking':
      return {
        title: 'Thinking…',
        hint: 'Tap to stop',
        icon: 'ellipsis-horizontal',
      };
    case 'speaking':
      return { title: 'Speaking', hint: 'Tap to stop', icon: 'volume-high' };
    case 'error':
      return {
        title: 'Voice stopped',
        hint: 'Tap to try again',
        icon: 'refresh',
      };
    default:
      return {
        title: 'Tap to talk',
        hint: 'Zuri listens when the circle is gold',
        icon: 'mic',
      };
  }
}

export function VoiceView(p: VoiceViewProps) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const words = stateWords(p.state, p.muted);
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

  const you = p.state === 'listening' ? p.heard : p.question;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <View style={styles.topBar}>
        <Text variant="headline">Talk to Zuri</Text>
        <Pressable onPress={p.onSettings} hitSlop={8} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Voice settings">
          <Ionicons name="options-outline" size={size['icon-md']} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.middle}>
        <Pressable
          onPress={p.onTap}
          style={styles.ringWrap}
          accessibilityRole="button"
          accessibilityLabel={`${words.title} ${words.hint}`}
          accessibilityLiveRegion="polite"
        >
          <Animated.View style={[styles.halo, live ? styles.haloLive : null, halo]} />
          <View style={[styles.ring, live ? styles.ringLive : null]}>
            <Ionicons name={words.icon} size={40} color={live ? colors['accent-text'] : colors.primary} />
          </View>
        </Pressable>
        <Text variant="title-2" style={styles.center} accessibilityRole="header">
          {words.title}
        </Text>
        <Text variant="subhead" color="text-muted" style={styles.center}>
          {words.hint}
        </Text>
        {!!p.message && (
          <Text
            variant="footnote"
            color={p.state === 'error' ? 'danger' : 'text-muted'}
            style={[styles.center, styles.message]}
            accessibilityLiveRegion="assertive"
          >
            {p.message}
          </Text>
        )}
      </View>

      <ScrollView style={styles.captions} contentContainerStyle={styles.captionsBody} accessibilityLabel="Captions">
        {!!you && (
          <View style={styles.bubble}>
            <Text variant="caption" color="text-subtle">
              You
            </Text>
            <Text variant="body" color="text-muted">
              {you}
            </Text>
          </View>
        )}
        {!!p.answer && p.state !== 'listening' && (
          <View style={styles.bubble}>
            <Text variant="caption" color="text-subtle">
              Zuri
            </Text>
            <Text variant="body">{p.answer}</Text>
          </View>
        )}
      </ScrollView>

      <View style={styles.actions}>
        <Button label="Type instead" size="sm" variant="text" icon="create-outline" onPress={p.onType} />
        <Button label={p.muted ? 'Unmute' : 'Mute'} size="sm" variant="secondary" icon={p.muted ? 'mic-outline' : 'mic-off-outline'} onPress={p.onMute} />
        <Button label="End" size="sm" variant="danger" icon="close" onPress={p.onEnd} />
      </View>
    </SafeAreaView>
  );
}

const RING = 168;

const useStyles = makeStyles(({ colors, space, radius, size }) => ({
  container: { flex: 1, backgroundColor: colors.surface },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: space[4],
    paddingVertical: space[2],
  },
  iconBtn: {
    minWidth: size['touch-target'],
    minHeight: size['touch-target'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  middle: {
    alignItems: 'center',
    paddingTop: space[6],
    paddingHorizontal: space[6],
    gap: space[2],
  },
  ringWrap: {
    width: RING + 48,
    height: RING + 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space[4],
  },
  halo: {
    position: 'absolute',
    width: RING + 40,
    height: RING + 40,
    borderRadius: radius.full,
    backgroundColor: colors['surface-sunken'],
  },
  haloLive: { backgroundColor: colors.tint },
  ring: {
    width: RING,
    height: RING,
    borderRadius: radius.full,
    borderWidth: 6,
    borderColor: colors.border,
    backgroundColor: colors['surface-raised'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringLive: { borderColor: colors.accent },
  center: { textAlign: 'center' },
  message: { marginTop: space[2] },
  captions: { flex: 1, marginTop: space[4] },
  captionsBody: {
    paddingHorizontal: space[5],
    gap: space[3],
    paddingBottom: space[4],
  },
  bubble: { gap: space[1] },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    paddingHorizontal: space[4],
    paddingVertical: space[3],
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: space[2],
  },
}));
