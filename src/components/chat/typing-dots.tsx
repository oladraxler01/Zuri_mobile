import React, { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, View } from 'react-native';
import { Text, useTheme } from '@/theme';

/**
 * Three dots that pulse while Zuri works on an answer, with what it's doing
 * ("Looking through your notes"). Static under Reduce Motion.
 */
export function TypingDots({ label }: { label: string }) {
  const { colors, space } = useTheme();
  const [reduce, setReduce] = useState(false);
  const [t] = useState(() => new Animated.Value(0));

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
  }, []);
  useEffect(() => {
    if (reduce) return;
    const loop = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduce, t]);

  const dot = (i: number) => {
    const start = i * 0.2;
    const opacity = reduce
      ? 0.6
      : t.interpolate({ inputRange: [0, start, start + 0.2, start + 0.4, 1], outputRange: [0.25, 0.25, 1, 0.25, 0.25] });
    return <Animated.View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors['text-muted'], opacity }} />;
  };

  return (
    <View
      style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 24 }}
      accessible
      accessibilityLiveRegion="polite"
      accessibilityLabel={label}
    >
      <View style={{ flexDirection: 'row', gap: space[1] }}>{[0, 1, 2].map(dot)}</View>
      <Text variant="footnote" color="text-subtle">
        {label}
      </Text>
    </View>
  );
}
