import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { ZuriFonts } from '@/constants/zuri-theme';
import { useNetwork } from '@/context/network-context';
import { onSyncStatusChange, syncSummary, type SyncSummary } from '@/services/phase3/status';

/** A save that finishes within this long is never shown, so a normal save doesn't flash a banner. */
export const SHOW_AFTER_MS = 6000;
/** How long "All changes saved" stays after a banner was shown. */
const SAVED_MS = 1800;

export const SAVING_TEXT = 'Saving your latest changes to Zuri…';
export const SAVED_TEXT = 'All changes saved';

/**
 * Online but changes still waiting: tell the student, quietly, that Zuri is on
 * it. Syncing is automatic (app open, back in front, back online, every change);
 * this banner never asks the student to do anything. Offline is the
 * OfflineBanner's job.
 */
export function SyncBanner() {
  const { isOnline } = useNetwork();
  const insets = useSafeAreaInsets();
  const [summary, setSummary] = useState<SyncSummary>(() => syncSummary());
  const [phase, setPhase] = useState<'hidden' | 'saving' | 'saved'>('hidden');
  const y = useSharedValue(-120);
  const showTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => onSyncStatusChange(() => setSummary(syncSummary())), []);

  const waiting = isOnline && summary.pending > 0;

  useEffect(() => {
    let savedTimer: ReturnType<typeof setTimeout> | undefined;
    if (waiting) {
      if (phase !== 'saving' && !showTimer.current) {
        showTimer.current = setTimeout(() => {
          showTimer.current = undefined;
          setPhase('saving');
        }, SHOW_AFTER_MS);
      }
    } else {
      if (showTimer.current) clearTimeout(showTimer.current);
      showTimer.current = undefined;
      if (phase === 'saving') {
        setPhase(isOnline ? 'saved' : 'hidden');
        if (isOnline) savedTimer = setTimeout(() => setPhase('hidden'), SAVED_MS);
      }
    }
    return () => clearTimeout(savedTimer);
  }, [waiting, isOnline, phase]);

  useEffect(() => () => clearTimeout(showTimer.current), []);

  useEffect(() => {
    y.value = withTiming(phase === 'hidden' ? -120 : 0, { duration: 300, easing: Easing.out(Easing.cubic) });
  }, [phase, y]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const saved = phase === 'saved';

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.banner, { paddingTop: insets.top + 8 }, saved && styles.saved, style]}
      accessibilityLiveRegion="polite"
      testID="sync-banner"
    >
      <Ionicons name={saved ? 'cloud-done-outline' : 'cloud-upload-outline'} size={16} color="#fff" />
      <Text style={styles.text}>{phase === 'hidden' ? '' : saved ? SAVED_TEXT : SAVING_TEXT}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 99,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: '#1f3a5f',
  },
  saved: {
    backgroundColor: '#2f6b3a',
  },
  text: {
    fontFamily: ZuriFonts.bodyMedium,
    fontSize: 13,
    color: '#fff',
    flexShrink: 1,
  },
});
