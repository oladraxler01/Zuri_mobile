import React, { useEffect, useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { haptics, makeStyles, Text } from '@/theme';
import { Burst } from './motion';

const NODE = 48;
const HEIGHT = 208;

/** Where each number sits: across (0 to 1), and how far down. */
const NODES = [
  { n: 8, x: 0.5, row: 0, up: null },
  { n: 4, x: 0.25, row: 1, up: 8 },
  { n: 12, x: 0.75, row: 1, up: 8 },
  { n: 2, x: 0.125, row: 2, up: 4 },
  { n: 6, x: 0.375, row: 2, up: 4 },
  { n: 10, x: 0.625, row: 2, up: 12 },
  { n: 14, x: 0.875, row: 2, up: 12 },
] as const;

/** Looking for 6: at each step, the right way, what choosing it rules out, and what to say after the wrong one. */
const STEPS = [
  { from: 8, right: 4, wrong: 12, hint: '6 is smaller than 8, so it can’t be over there. Try the other side.' },
  { from: 4, right: 6, wrong: 2, hint: '6 is bigger than 4. Try the other side.' },
] as const;
const RULED_OUT: number[][] = [[], [12, 10, 14], [12, 10, 14, 2]];

/** A search tree to walk down: each right choice makes the other half fall away. */
export function SearchTree({ onFound }: { onFound: () => void }) {
  const styles = useStyles();
  const [width, setWidth] = useState(0);
  const [step, setStep] = useState(0);
  const [miss, setMiss] = useState({ n: 0, times: 0 });
  const now = STEPS[step];
  const at = (x: number, row: number) => ({ x: x * width, y: NODE / 2 + (row * (HEIGHT - NODE)) / 2 });

  const tap = (n: number) => {
    if (!now) return;
    if (n === now.wrong) {
      haptics.warning();
      return setMiss({ n, times: miss.times + 1 });
    }
    if (n !== now.right) return;
    setMiss({ n: 0, times: miss.times });
    setStep(step + 1);
    if (step === STEPS.length - 1) {
      haptics.success();
      onFound();
    } else haptics.light();
  };

  return (
    <View style={styles.wrap}>
      <View testID="search-tree" style={styles.tree} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
        {NODES.map(({ n, x, row, up }) => {
          const parent = NODES.find((p) => p.n === up);
          if (!parent) return null;
          const a = at(parent.x, parent.row);
          const b = at(x, row);
          const long = Math.hypot(b.x - a.x, b.y - a.y);
          return (
            <Fade key={n} out={RULED_OUT[step].includes(n)} style={[styles.edge, { width: long, left: (a.x + b.x - long) / 2, top: (a.y + b.y) / 2 - 1, transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }] }]} />
          );
        })}
        {NODES.map(({ n, x, row }) => {
          const p = at(x, row);
          const choice = !!now && (n === now.right || n === now.wrong);
          const walked = STEPS.slice(0, step).some((s) => s.from === n) || now?.from === n;
          const found = !now && n === 6;
          return (
            <Fade key={n} out={RULED_OUT[step].includes(n)} shake={miss.n === n ? miss.times : 0} beat={choice} style={[styles.spot, { left: p.x - NODE / 2, top: p.y - NODE / 2 }]}>
              {found && <Burst />}
              <Pressable
                disabled={!choice}
                onPress={() => tap(n)}
                accessibilityRole="button"
                accessibilityLabel={choice ? `Go to ${n}` : `${n}`}
                accessibilityState={{ disabled: !choice, selected: walked || found }}
                style={[styles.node, choice && styles.choice, walked && styles.walked, found && styles.found]}
              >
                <Text variant="headline" color={found ? 'on-accent' : 'text'}>
                  {n}
                </Text>
              </Pressable>
            </Fade>
          );
        })}
      </View>
      <View style={styles.hint} accessibilityLiveRegion="polite">
        {!!miss.n && now && <Text color="text">{now.hint}</Text>}
      </View>
    </View>
  );
}

/** A part of the tree: fades when ruled out, shakes on a wrong tap, breathes while it can be tapped. */
function Fade({ out, shake = 0, beat = false, style, children }: { out: boolean; shake?: number; beat?: boolean; style: React.ComponentProps<typeof Animated.View>['style']; children?: React.ReactNode }) {
  const still = useReducedMotion();
  const seen = useSharedValue(1);
  const side = useSharedValue(0);
  const grow = useSharedValue(1);
  useEffect(() => {
    seen.value = withTiming(out ? 0.18 : 1, { duration: 450 });
  }, [out, seen]);
  useEffect(() => {
    if (shake && !still) side.value = withSequence(...[-9, 8, -6, 4, 0].map((x) => withTiming(x, { duration: 60 })));
  }, [shake, side, still]);
  useEffect(() => {
    grow.value = beat && !still ? withRepeat(withTiming(1.1, { duration: 700 }), -1, true) : withTiming(1, { duration: 200 });
  }, [beat, grow, still]);
  const moving = useAnimatedStyle(() => ({ opacity: seen.value }));
  const nudge = useAnimatedStyle(() => ({ transform: [{ translateX: side.value }, { scale: grow.value }] }));
  // Two layers: an edge's own rotation stays on the outer one.
  return (
    <Animated.View style={[style, moving]}>
      {children && <Animated.View style={nudge}>{children}</Animated.View>}
    </Animated.View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: t.space[4] },
  tree: { height: HEIGHT, width: '100%', maxWidth: 420, alignSelf: 'center' },
  edge: { position: 'absolute', height: 2, backgroundColor: t.colors['border-strong'] },
  spot: { position: 'absolute', width: NODE, height: NODE },
  node: { width: NODE, height: NODE, borderRadius: t.radius.full, borderWidth: 2, borderColor: t.colors['border-strong'], backgroundColor: t.colors.surface, alignItems: 'center', justifyContent: 'center' },
  choice: { borderColor: t.colors.accent, borderStyle: 'dashed' },
  walked: { backgroundColor: t.colors['surface-raised'], borderColor: t.colors.accent },
  found: { backgroundColor: t.colors.accent, borderColor: t.colors.accent },
  hint: { minHeight: 48 },
}));
