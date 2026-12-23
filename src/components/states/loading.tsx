import React, { useEffect } from 'react';
import { View, Text, ActivityIndicator, type DimensionValue, type ViewStyle } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import { makeStyles, useTheme } from '@/theme';

/** Centered spinner with an optional label. */
export function LoadingState({ label, style }: { label?: string; style?: ViewStyle }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.center, style]} accessibilityRole="progressbar" accessibilityLabel={label ?? 'Loading'}>
      <ActivityIndicator size="large" color={colors['accent-text']} />
      {!!label && <Text style={styles.label}>{label}</Text>}
    </View>
  );
}

/** Pulsing grey block used as a placeholder while content loads. */
export function Skeleton({
  width = '100%',
  height = 16,
  radius = 8,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: ViewStyle;
}) {
  const { colors } = useTheme();
  const o = useSharedValue(0.5);
  useEffect(() => {
    o.value = withRepeat(withTiming(1, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, []);
  const anim = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View
      style={[{ width, height, borderRadius: radius, backgroundColor: colors['surface-sunken'] }, anim, style]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    />
  );
}

/** Placeholder shaped like a list card. */
export function SkeletonCard() {
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <Skeleton width={42} height={42} radius={12} />
      <View style={{ flex: 1, gap: 8 }}>
        <Skeleton width="35%" height={10} />
        <Skeleton width="85%" height={14} />
        <Skeleton width="55%" height={12} />
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[4],
    padding: t.space[6],
  },
  label: { ...t.type.subhead,
    color: t.colors['text-subtle'],
  },
  card: {
    flexDirection: 'row',
    gap: t.space[4],
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: t.space[4],
   boxShadow: t.shadows.card },
}));
