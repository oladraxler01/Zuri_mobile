import React, { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { useNetwork } from '@/context/network-context';
import { makeStyles, useTheme } from '@/theme';

/**
 * Slides down from the top when the device goes offline, and briefly
 * confirms when the connection comes back.
 */
export function OfflineBanner() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { isOnline } = useNetwork();
  const insets = useSafeAreaInsets();
  const [showBackOnline, setShowBackOnline] = useState(false);
  const wasOffline = useRef(false);
  const y = useSharedValue(-120);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    if (!isOnline) {
      wasOffline.current = true;
      setShowBackOnline(false);
      y.value = withTiming(0, { duration: 300, easing: Easing.out(Easing.cubic) });
    } else if (wasOffline.current) {
      wasOffline.current = false;
      setShowBackOnline(true);
      timer = setTimeout(() => {
        y.value = withTiming(-120, { duration: 300 });
      }, 2200);
    }
    return () => clearTimeout(timer);
  }, [isOnline]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const online = isOnline && showBackOnline;

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.banner, { paddingTop: insets.top + 8 }, online && styles.online, style]}
      accessibilityLiveRegion="polite"
    >
      <Ionicons name={online ? 'cloud-done-outline' : 'cloud-offline-outline'} size={16} color={colors['text-on-inverse']} />
      <Text style={styles.text}>
        {online ? 'Back online' : 'You’re offline. Your changes are saved and will upload automatically.'}
      </Text>
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
    paddingHorizontal: t.space[4],
    paddingBottom: t.space[3],
    backgroundColor: t.colors['surface-inverse'],
  },
  online: {
    backgroundColor: t.colors.success,
  },
  text: { ...t.type.caption,
    color: t.colors['text-on-inverse'],
    flexShrink: 1,
  },
}));
