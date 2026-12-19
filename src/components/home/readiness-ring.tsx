import React from 'react';
import { View } from 'react-native';
import { Text, useTheme } from '@/theme';

/**
 * Exam readiness ring (design system: ReadinessRing). Track `surface-sunken`,
 * arc `accent`. Drawn with two clipped half-rings, so it needs no SVG library.
 */
export function ReadinessRing({ percent, size = 88, stroke = 10 }: { percent: number; size?: number; stroke?: number }) {
  const { colors } = useTheme();
  const p = Math.max(0, Math.min(100, Math.round(percent)));
  const deg = p * 3.6;
  const half = size / 2;
  // A circle with only its top and right borders coloured is a 180° arc from -45° to 135°.
  const arc = (rotate: number) => ({
    position: 'absolute' as const,
    width: size,
    height: size,
    borderRadius: half,
    borderWidth: stroke,
    borderColor: 'transparent',
    borderTopColor: colors.accent,
    borderRightColor: colors.accent,
    transform: [{ rotate: `${rotate}deg` }],
  });

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Readiness ${p} percent`}
      accessibilityValue={{ min: 0, max: 100, now: p }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <View style={{ position: 'absolute', width: size, height: size, borderRadius: half, borderWidth: stroke, borderColor: colors['surface-sunken'] }} />
      {p > 0 && (
        <View style={{ position: 'absolute', left: half, top: 0, width: half, height: size, overflow: 'hidden' }}>
          <View style={[arc(-135 + Math.min(deg, 180)), { left: -half }]} />
        </View>
      )}
      {deg > 180 && (
        <View style={{ position: 'absolute', left: 0, top: 0, width: half, height: size, overflow: 'hidden' }}>
          <View style={arc(deg - 135)} />
        </View>
      )}
      <Text variant="headline" style={{ fontVariant: ['tabular-nums'] }}>
        {p}%
      </Text>
    </View>
  );
}
