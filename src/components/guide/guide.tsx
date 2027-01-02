import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, BackHandler, findNodeHandle, Platform, Pressable, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { Button, makeStyles, Text, useTheme } from '@/theme';
import { endGuide, findGuideTarget, GUIDE_STEPS, type Measurable, nextGuideStep, useGuideHome, useGuideStep } from './guide-store';

type Box = { x: number; y: number; width: number; height: number };
const ROOM = 6;

/** Where it is on the screen; nothing at all if the phone doesn't say in time. */
const measure = (view: Measurable) =>
  new Promise<Box>((done) => {
    view.measureInWindow((x, y, width, height) => done({ x, y, width, height }));
    setTimeout(() => done({ x: 0, y: 0, width: 0, height: 0 }), 100);
  });

/**
 * A green cover over everything except the one button to press. It sits over the tabs as well, and
 * only while Home is in front.
 */
export function Guide() {
  const reveal = useGuideHome();
  const at = useGuideStep();
  const step = GUIDE_STEPS[at];
  return reveal && step ? <Cover key={step.id} at={at} reveal={reveal} /> : null;
}

function Cover({ at, reveal }: { at: number; reveal: () => void }) {
  const styles = useStyles();
  const { radius } = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const cover = useRef<Measurable>(null);
  const words = useRef<Measurable>(null);
  const [hole, setHole] = useState<Box | null>(null);
  const step = GUIDE_STEPS[at];
  const last = at === GUIDE_STEPS.length - 1;

  // Measured from the real button, again whenever the screen or the text size changes.
  useEffect(() => {
    let live = true;
    reveal();
    const timer = setTimeout(async () => {
      const target = findGuideTarget(step.id);
      // They swapped this quick action for another: nothing to point at, so on to the next.
      if (!target) return nextGuideStep();
      if (!cover.current) return;
      const [b, origin] = await Promise.all([measure(target.view), measure(cover.current)]);
      if (live && b.width) setHole({ x: b.x - origin.x - ROOM, y: b.y - origin.y - ROOM, width: b.width + ROOM * 2, height: b.height + ROOM * 2 });
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [step.id, width, height, fontScale]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      endGuide();
      return true;
    });
    return () => sub.remove();
  }, []);

  const shown = !!hole;
  useEffect(() => {
    const node = shown && words.current && Platform.OS !== 'web' ? findNodeHandle(words.current) : null;
    if (node) AccessibilityInfo.setAccessibilityFocus(node);
  }, [shown]);

  const press = () => {
    const target = findGuideTarget(step.id);
    nextGuideStep();
    target?.press();
  };
  // One ring so thick that it covers the screen: its middle is the hole, with round corners.
  const ring = Math.max(width, height) * 1.5;
  const above = hole && hole.y > height / 2;

  return (
    <View ref={cover} collapsable={false} style={styles.cover} pointerEvents={hole ? 'auto' : 'none'} accessibilityViewIsModal>
      {hole && (
        <Animated.View entering={FadeIn.duration(180).reduceMotion(ReduceMotion.System)} style={styles.cover}>
          <View
            pointerEvents="none"
            style={[styles.ring, { left: hole.x - ring, top: hole.y - ring, width: hole.width + ring * 2, height: hole.height + ring * 2, borderWidth: ring, borderRadius: ring + radius.md }]}
          />
          <View pointerEvents="none" style={[styles.edge, { left: hole.x, top: hole.y, width: hole.width, height: hole.height }]} />
          <Pressable onPress={press} accessibilityRole="button" accessibilityLabel={step.title} accessibilityHint={step.body} style={[styles.hole, { left: hole.x, top: hole.y, width: hole.width, height: hole.height }]} />
          <View style={[styles.words, above ? { bottom: height - hole.y + 28 } : { top: hole.y + hole.height + 28 }]}>
            <View ref={words} collapsable={false} accessible accessibilityLabel={`Step ${at + 1} of ${GUIDE_STEPS.length}. ${step.title}. ${step.body}`}>
              <Text variant="headline" color="accent">{`${at + 1} of ${GUIDE_STEPS.length}`}</Text>
              <Text variant="title-1" color="text-on-inverse">
                {step.title}
              </Text>
              <Text color="text-on-inverse">{step.body}</Text>
            </View>
            <View style={styles.buttons}>
              <Button variant="gold" label={last ? 'Done' : 'Next'} onPress={nextGuideStep} />
              {!last && (
                <Pressable onPress={endGuide} accessibilityRole="button" style={styles.skip}>
                  <Text variant="headline" color="text-on-inverse">
                    Skip
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        </Animated.View>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cover: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, overflow: 'hidden' },
  // 95% of the brand green: any lighter and the page's own words mix with the guide's.
  ring: { position: 'absolute', borderColor: `${t.colors['surface-inverse']}F2` },
  edge: { position: 'absolute', borderWidth: 2, borderColor: t.colors.accent, borderRadius: t.radius.md },
  hole: { position: 'absolute' },
  words: { position: 'absolute', left: t.space[6], right: t.space[6], maxWidth: 440, gap: t.space[4] },
  buttons: { flexDirection: 'row', alignItems: 'center', gap: t.space[4] },
  skip: { minHeight: t.size['touch-target'], minWidth: t.size['touch-target'], justifyContent: 'center', alignItems: 'center' },
}));
