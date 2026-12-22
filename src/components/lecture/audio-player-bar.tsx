import React, { useState } from 'react';
import { View, Text, Pressable, LayoutChangeEvent, GestureResponderEvent } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AudioPlayer, AudioStatus } from 'expo-audio';
import { formatClock } from '@/utils/time';
import { makeStyles, useTheme } from '@/theme';

const RATES = [1, 1.25, 1.5, 2, 0.75];

/** Compact player pinned to the bottom of the lecture screen. */
export function AudioPlayerBar({
  player,
  status,
  fallbackDuration,
  part,
}: {
  player: AudioPlayer;
  status: AudioStatus;
  fallbackDuration: number;
  /** Several recording files: which one is playing, and how to switch. */
  part?: { index: number; count: number; go: (index: number) => void };
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [trackWidth, setTrackWidth] = useState(0);
  const [rateIdx, setRateIdx] = useState(0);

  const duration = status.duration || fallbackDuration || 0;
  const current = Math.min(status.currentTime || 0, duration);
  const pct = duration > 0 ? current / duration : 0;

  const toggle = () => {
    if (status.playing) {
      player.pause();
    } else {
      if (duration > 0 && current >= duration - 0.25) player.seekTo(0);
      player.play();
    }
  };

  const skip = (delta: number) => {
    player.seekTo(Math.max(0, Math.min(duration, current + delta)));
  };

  const onTrackPress = (e: GestureResponderEvent) => {
    if (!trackWidth || !duration) return;
    const ratio = Math.max(0, Math.min(1, e.nativeEvent.locationX / trackWidth));
    player.seekTo(ratio * duration);
  };

  const cycleRate = () => {
    const next = (rateIdx + 1) % RATES.length;
    setRateIdx(next);
    player.setPlaybackRate(RATES[next]);
  };

  return (
    <View style={styles.bar}>
      {part && (
        <View style={styles.partRow}>
          <Pressable
            onPress={() => part.go(part.index - 1)}
            disabled={part.index === 0}
            hitSlop={10}
            accessibilityLabel="Previous part"
            style={{ opacity: part.index === 0 ? 0.3 : 1 }}
          >
            <Ionicons name="chevron-back" size={16} color={colors.text} />
          </Pressable>
          <Text style={styles.partText}>
            Part {part.index + 1} of {part.count}
          </Text>
          <Pressable
            onPress={() => part.go(part.index + 1)}
            disabled={part.index >= part.count - 1}
            hitSlop={10}
            accessibilityLabel="Next part"
            style={{ opacity: part.index >= part.count - 1 ? 0.3 : 1 }}
          >
            <Ionicons name="chevron-forward" size={16} color={colors.text} />
          </Pressable>
        </View>
      )}
      <Pressable
        onPress={onTrackPress}
        onLayout={(e: LayoutChangeEvent) => setTrackWidth(e.nativeEvent.layout.width)}
        style={styles.trackHit}
        accessibilityRole="adjustable"
        accessibilityLabel="Playback position"
        accessibilityValue={{ min: 0, max: Math.round(duration), now: Math.round(current) }}
      >
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pct * 100}%` }]} />
        </View>
        <View style={[styles.knob, { left: Math.max(0, pct * trackWidth - 6) }]} />
      </Pressable>

      <View style={styles.row}>
        <Text style={styles.time}>{formatClock(current)}</Text>

        <View style={styles.controls}>
          <Pressable onPress={() => skip(-15)} hitSlop={10} accessibilityLabel="Back 15 seconds">
            <Ionicons name="play-back" size={20} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={toggle}
            style={({ pressed }) => [styles.play, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel={status.playing ? 'Pause' : 'Play'}
          >
            {status.isBuffering && !status.playing ? (
              <Ionicons name="hourglass-outline" size={20} color={colors['on-primary']} />
            ) : (
              <Ionicons name={status.playing ? 'pause' : 'play'} size={22} color={colors['on-primary']} />
            )}
          </Pressable>
          <Pressable onPress={() => skip(15)} hitSlop={10} accessibilityLabel="Forward 15 seconds">
            <Ionicons name="play-forward" size={20} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.right}>
          <Pressable onPress={cycleRate} style={styles.rate} accessibilityLabel="Playback speed">
            <Text style={styles.rateText}>{RATES[rateIdx]}×</Text>
          </Pressable>
          <Text style={styles.time}>{formatClock(duration)}</Text>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: {
    backgroundColor: t.colors['surface-raised'],
    borderTopWidth: 1,
    borderTopColor: t.colors.border,
    paddingHorizontal: t.space[5],
    paddingTop: t.space[2],
    paddingBottom: t.space[3],
  },
  partRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space[4], paddingBottom: 2 },
  partText: { ...t.type.caption, color: t.colors['text-subtle'] },
  trackHit: {
    height: 22,
    justifyContent: 'center',
  },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: t.colors['surface-sunken'],
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: t.colors.accent,
  },
  knob: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.primary,
    top: 5,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  time: { ...t.type.caption,
    color: t.colors['text-subtle'],
    minWidth: 44,
    fontVariant: ['tabular-nums'],
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[6],
  },
  play: {
    width: 46,
    height: 46,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    minWidth: 44,
    justifyContent: 'flex-end',
  },
  rate: {
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.sm,
    paddingHorizontal: t.space[2],
    paddingVertical: 2,
  },
  rateText: { ...t.type.caption,
    color: t.colors.text,
  },
}));
