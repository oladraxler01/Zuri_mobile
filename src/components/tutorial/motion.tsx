import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { makeStyles, Text, useTheme, type TextProps } from '@/theme';

/** The moving parts of the tutorial. With Reduce Motion on, each one shows its final state and stays still. */

/** Something new on the stage: rises in. `order` staggers a group. */
export function Rise({ order = 0, children, style }: { order?: number; children: React.ReactNode; style?: React.ComponentProps<typeof Animated.View>['style'] }) {
  return (
    <Animated.View entering={FadeInDown.delay(order * 130).duration(380).reduceMotion(ReduceMotion.System)} style={style}>
      {children}
    </Animated.View>
  );
}

/** Counts 0 to `to`, one every `every` ms, while `on`. Straight to the end with Reduce Motion. */
export function useCount(to: number, every: number, on: boolean): number {
  const still = useReducedMotion();
  const [n, setN] = useState(0);
  const running = on && !still && n < to;
  useEffect(() => {
    if (!running) return;
    const t = setTimeout(() => setN((x) => x + 1), every);
    return () => clearTimeout(t);
  }, [running, n, every]);
  return on && still ? to : n;
}

/** Words that arrive one at a time, the way Zuri hears and writes them. Read out as one sentence. */
export function Words({ text, shown, variant = 'body', color }: { text: string; shown: number; variant?: TextProps['variant']; color?: TextProps['color'] }) {
  const styles = useStyles();
  return (
    <View style={styles.words} accessible accessibilityLabel={text}>
      {text.split(' ').map((w, i) =>
        i < shown ? (
          <Rise key={i}>
            <Text variant={variant} color={color}>
              {w}
            </Text>
          </Rise>
        ) : (
          // Holds its place, so nothing below jumps as the words arrive.
          <Text key={i} variant={variant} style={styles.unseen}>
            {w}
          </Text>
        )
      )}
    </View>
  );
}

/** Rings going out from whatever is in the middle: "tap here", or "listening". */
export function Rings({ size, on, children }: { size: number; on: boolean; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={[styles.middle, { width: size * 1.4, height: size * 1.4 }]}>
      {on && [0, 1, 2].map((i) => <Ring key={i} size={size} wait={i * 700} />)}
      {children}
    </View>
  );
}

function Ring({ size, wait }: { size: number; wait: number }) {
  const styles = useStyles();
  const still = useReducedMotion();
  const v = useSharedValue(still ? 0.4 : 0);
  useEffect(() => {
    if (still) return;
    v.value = withDelay(wait, withRepeat(withTiming(1, { duration: 2100, easing: Easing.out(Easing.quad) }), -1));
    return () => cancelAnimation(v);
  }, [still, v, wait]);
  const style = useAnimatedStyle(() => ({ opacity: v.value === 0 ? 0 : (1 - v.value) * 0.7, transform: [{ scale: 1 + v.value * 0.95 }] }));
  return <Animated.View pointerEvents="none" style={[styles.ring, { width: size, height: size }, style]} />;
}

const BARS = 29;

/** A voice: rises when it starts, falls flat when it stops. */
export function Wave({ on }: { on: boolean }) {
  const styles = useStyles();
  const still = useReducedMotion();
  const clock = useSharedValue(0);
  const loud = useSharedValue(0);
  useEffect(() => {
    loud.value = withTiming(on ? 1 : 0, { duration: 350 });
    if (on && !still) {
      clock.value = 0;
      clock.value = withRepeat(withTiming(1, { duration: 3600, easing: Easing.linear }), -1);
    } else cancelAnimation(clock);
    return () => cancelAnimation(clock);
  }, [on, still, clock, loud]);
  return (
    <View style={styles.wave} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: BARS }, (_, i) => (
        <Bar key={i} i={i} clock={clock} loud={loud} />
      ))}
    </View>
  );
}

function Bar({ i, clock, loud }: { i: number; clock: SharedValue<number>; loud: SharedValue<number> }) {
  const styles = useStyles();
  // Louder in the middle, and never the same as the bar beside it. Whole turns, so the loop has no seam.
  const reach = 0.35 + 0.65 * Math.sin((Math.PI * (i + 1)) / (BARS + 1));
  const fast = 3 + (i % 4);
  const style = useAnimatedStyle(() => {
    const a = Math.sin(2 * Math.PI * (clock.value * fast) + i * 0.9);
    const b = Math.sin(2 * Math.PI * (clock.value * 2) + i * 0.35);
    return { transform: [{ scaleY: 0.08 + loud.value * reach * (0.3 + 0.7 * Math.abs(a * 0.6 + b * 0.4)) }] };
  });
  return <Animated.View style={[styles.bar, style]} />;
}

/** A highlighter pen drawn across what's inside, left to right. */
export function Highlight({ on, children }: { on: boolean; children: React.ReactNode }) {
  const styles = useStyles();
  const still = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = still ? Number(on) : withTiming(on ? 1 : 0, { duration: on ? 650 : 200, easing: Easing.out(Easing.cubic) });
  }, [on, still, v]);
  const style = useAnimatedStyle(() => ({ width: `${v.value * 100}%` }));
  return (
    <View style={styles.highlight}>
      <Animated.View pointerEvents="none" style={[styles.pen, style]} />
      {children}
    </View>
  );
}

/** Three dots while Zuri thinks. */
export function Thinking() {
  const styles = useStyles();
  return (
    <View style={styles.dots} accessible accessibilityLabel="Zuri is thinking">
      {[0, 1, 2].map((i) => (
        <Dot key={i} wait={i * 160} />
      ))}
    </View>
  );
}

function Dot({ wait }: { wait: number }) {
  const styles = useStyles();
  const still = useReducedMotion();
  const v = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    v.value = withDelay(wait, withRepeat(withTiming(1, { duration: 420, easing: Easing.inOut(Easing.quad) }), -1, true));
    return () => cancelAnimation(v);
  }, [still, v, wait]);
  const style = useAnimatedStyle(() => ({ opacity: 0.4 + v.value * 0.6, transform: [{ translateY: -5 * v.value }] }));
  return <Animated.View style={[styles.dot, style]} />;
}

const SPARKS = 14;

/** A small burst of gold for getting it right. Nothing at all with Reduce Motion. */
export function Burst() {
  const styles = useStyles();
  const still = useReducedMotion();
  if (still) return null;
  return (
    <View pointerEvents="none" style={styles.burst}>
      {Array.from({ length: SPARKS }, (_, i) => (
        <Spark key={i} i={i} />
      ))}
    </View>
  );
}

function Spark({ i }: { i: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const v = useSharedValue(0);
  useEffect(() => {
    v.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [v]);
  const angle = (2 * Math.PI * i) / SPARKS;
  const far = 58 + (i % 3) * 22;
  const style = useAnimatedStyle(() => ({
    opacity: 1 - v.value,
    transform: [{ translateX: Math.cos(angle) * far * v.value }, { translateY: Math.sin(angle) * far * v.value + 26 * v.value * v.value }, { scale: 1 - v.value * 0.5 }],
  }));
  return <Animated.View style={[styles.spark, { backgroundColor: i % 3 ? colors.accent : colors.text }, style]} />;
}

const WAVE_HEIGHT = 56;

const useStyles = makeStyles((t) => ({
  words: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 5 },
  unseen: { opacity: 0 },
  middle: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  ring: { position: 'absolute', borderRadius: t.radius.full, borderWidth: 2, borderColor: t.colors.accent },
  wave: { height: WAVE_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space[1] },
  bar: { width: 4, height: WAVE_HEIGHT, borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  highlight: { borderRadius: t.radius.sm, overflow: 'hidden', paddingHorizontal: t.space[2], paddingVertical: t.space[1] },
  pen: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: t.colors.accent, opacity: 0.28 },
  dots: { flexDirection: 'row', gap: t.space[2], height: t.space[6], alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: t.radius.full, backgroundColor: t.colors.accent },
  burst: { position: 'absolute', left: '50%', top: '50%' },
  spark: { position: 'absolute', width: 7, height: 7, borderRadius: t.radius.full },
}));
