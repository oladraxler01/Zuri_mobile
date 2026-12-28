import React, { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { haptics, makeStyles, Skeleton, Text, useTheme } from '@/theme';
import { Highlight, Rings, Rise, Thinking, useCount, Wave, Words } from './motion';
import { SAMPLE } from './sample';
import { SearchTree } from './search-tree';

export interface SceneProps {
  /** The student did it: the way on opens. */
  onDone: () => void;
}

const MIC = 84;
const WORD_MS = 170;
const wordCount = (s: string) => s.split(' ').length;

/** Tap to record, watch the words arrive, tap to stop. */
export function RecordScene({ onDone }: SceneProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [on, setOn] = useState(false);
  const said = SAMPLE.heard.join(' ');
  const shown = useCount(wordCount(said), WORD_MS, on);
  const press = () => {
    haptics.light();
    if (on) onDone();
    else setOn(true);
  };
  const seconds = Math.round((shown * WORD_MS) / 1000);

  return (
    <View style={styles.stage}>
      <View style={styles.heard}>
        {on && <Words text={said} shown={shown} variant="title-2" />}
      </View>
      <Wave on={on} />
      <Rings size={MIC} on>
        <Pressable onPress={press} accessibilityRole="button" accessibilityLabel={on ? 'Stop the sample' : 'Record the sample'} style={({ pressed }) => [styles.mic, pressed && styles.pressed]}>
          {on ? <View style={styles.stop} /> : <Ionicons name="mic" size={36} color={colors['on-accent']} />}
        </Pressable>
      </Rings>
      <Text variant="footnote" color="text-muted" style={styles.center} accessibilityLiveRegion="polite">
        {on ? `0:0${seconds}  ·  Tap to stop` : 'Tap to start'}
      </Text>
    </View>
  );
}

const WRITE_MS = 1100;

/** The words become ideas; tapping an idea finds the words again. */
export function NotesScene({ onDone }: SceneProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const still = useReducedMotion();
  const [written, setWritten] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  useEffect(() => {
    const t = setTimeout(() => setWritten(true), still ? 0 : WRITE_MS);
    return () => clearTimeout(t);
  }, [still]);

  return (
    <View style={styles.stage}>
      <View style={styles.card}>
        <Text variant="footnote" color="text-muted">
          {written ? 'Key ideas' : 'Writing your notes…'}
        </Text>
        {!written && (
          <View style={styles.lines}>
            <Skeleton height={20} />
            <Skeleton height={20} width="80%" />
          </View>
        )}
        {written &&
          SAMPLE.ideas.map((idea, i) => (
            <Rise key={idea} order={i}>
              <Pressable
                onPress={() => {
                  haptics.light();
                  setOpen(i);
                  onDone();
                }}
                accessibilityRole="button"
                accessibilityLabel={`${idea}. Show where it came from`}
                accessibilityState={{ selected: open === i }}
                style={({ pressed }) => [styles.idea, open === i && styles.ideaOn, pressed && styles.pressed]}
              >
                <Text variant="headline" style={styles.flex}>
                  {idea}
                </Text>
                <Ionicons name={open === i ? 'checkmark' : 'arrow-down'} size={20} color={colors.accent} />
              </Pressable>
            </Rise>
          ))}
      </View>
      <View style={styles.quote} accessibilityLiveRegion="polite">
        {open !== null && (
          <Rise key={open} style={styles.source}>
            <Text variant="footnote" color="text-muted">
              What your lecturer said
            </Text>
            <Highlight on>
              <Text>{SAMPLE.heard[open]}</Text>
            </Highlight>
          </Rise>
        )}
      </View>
    </View>
  );
}

const THINK_MS = 1200;

/** Tap a question, and the answer writes itself with where it came from. */
export function AskScene({ onDone }: SceneProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const still = useReducedMotion();
  const [asked, setAsked] = useState<number | null>(null);
  const [answering, setAnswering] = useState(false);
  const answer = asked === null ? '' : SAMPLE.answers[asked];
  const total = wordCount(answer);
  const shown = useCount(total, 75, answering);
  const finished = answering && shown >= total;

  useEffect(() => {
    if (asked === null) return;
    const t = setTimeout(() => setAnswering(true), still ? 0 : THINK_MS);
    return () => clearTimeout(t);
  }, [asked, still]);
  useEffect(() => {
    if (finished) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  if (asked === null) {
    return (
      <View style={[styles.stage, styles.end]}>
        {SAMPLE.questions.map((q, i) => (
          <Rise key={q} order={i + 1}>
            <Pressable
              onPress={() => {
                haptics.light();
                setAsked(i);
              }}
              accessibilityRole="button"
              style={({ pressed }) => [styles.question, pressed && styles.pressed]}
            >
              <Text variant="headline" style={styles.flex}>
                {q}
              </Text>
              <Ionicons name="arrow-up-circle" size={24} color={colors.accent} />
            </Pressable>
          </Rise>
        ))}
      </View>
    );
  }
  return (
    <View style={styles.stage}>
      <Rise style={styles.mine}>
        <Text color="on-accent">{SAMPLE.questions[asked]}</Text>
      </Rise>
      {answering ? <Words text={answer} shown={shown} variant="title-2" /> : <Thinking />}
      {finished && (
        <Rise order={1} style={styles.source}>
          <Text variant="footnote" color="text-muted">
            From your lecture
          </Text>
          <Highlight on>
            <Text>{SAMPLE.heard[SAMPLE.from[asked]]}</Text>
          </Highlight>
        </Rise>
      )}
    </View>
  );
}

export function PractiseScene({ onDone }: SceneProps) {
  const styles = useStyles();
  return (
    <View style={styles.stage}>
      <SearchTree onFound={onDone} />
    </View>
  );
}

const DROP_MS = 900;

/** A phone at 9:45. The reminder drops in; tapping it opens what's needed for class. */
export function RemindScene({ onDone }: SceneProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const still = useReducedMotion();
  const [open, setOpen] = useState(false);
  const y = useSharedValue(still ? 0 : -160);
  useEffect(() => {
    if (!still) y.value = withDelay(DROP_MS, withSpring(0, { damping: 13, stiffness: 120 }));
    const t = setTimeout(() => haptics.light(), still ? 0 : DROP_MS);
    return () => clearTimeout(t);
  }, [still, y]);
  const drop = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }], opacity: y.value < -120 ? 0 : 1 }));

  return (
    <View style={styles.stage}>
      <View style={styles.phone}>
        <Text variant="footnote" color="text-muted" style={styles.center}>
          Monday
        </Text>
        <Text variant="display" style={styles.center}>
          9:45
        </Text>
        <Animated.View style={drop}>
          <Pressable
            disabled={open}
            onPress={() => {
              haptics.success();
              setOpen(true);
              onDone();
            }}
            accessibilityRole="button"
            accessibilityLabel={`${SAMPLE.reminder.title}. ${SAMPLE.reminder.body}`}
            style={({ pressed }) => [styles.note, pressed && styles.pressed]}
          >
            <View style={styles.noteIcon}>
              <Ionicons name="notifications" size={20} color={colors['on-accent']} />
            </View>
            <View style={styles.flex}>
              <Text variant="headline">{SAMPLE.reminder.title}</Text>
              <Text variant="footnote" color="text-muted">
                {SAMPLE.reminder.body}
              </Text>
            </View>
          </Pressable>
        </Animated.View>
        {open &&
          SAMPLE.ready.map((line, i) => (
            <Rise key={line} order={i} style={styles.ready}>
              <Ionicons name="checkmark-circle" size={20} color={colors.accent} />
              <Text style={styles.flex}>{line}</Text>
            </Rise>
          ))}
      </View>
    </View>
  );
}

export function TurnScene() {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.stage} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Rings size={MIC} on>
        <View style={styles.mic}>
          <Ionicons name="mic" size={36} color={colors['on-accent']} />
        </View>
      </Rings>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  stage: { flexGrow: 1, justifyContent: 'center', gap: t.space[4], paddingTop: t.space[2] },
  end: { justifyContent: 'flex-end', gap: t.space[3] },
  flex: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.6 },
  // Room for all the words at once, so the microphone never moves under a thumb.
  heard: { minHeight: 112, justifyContent: 'flex-end' },
  mic: { width: MIC, height: MIC, borderRadius: t.radius.full, backgroundColor: t.colors.accent, alignItems: 'center', justifyContent: 'center' },
  stop: { width: 28, height: 28, borderRadius: t.radius.sm, backgroundColor: t.colors['on-accent'] },
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4], gap: t.space[3], minHeight: 176 },
  lines: { gap: t.space[4], paddingTop: t.space[2] },
  idea: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: 52, paddingHorizontal: t.space[3], paddingVertical: t.space[2], borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors.border },
  ideaOn: { borderColor: t.colors.accent },
  source: { gap: t.space[2] },
  /** Kept free, so the ideas don't move when a quote appears. */
  quote: { minHeight: 84 },
  question: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: 60, padding: t.space[4], borderRadius: t.radius.lg, backgroundColor: t.colors['surface-raised'] },
  mine: { alignSelf: 'flex-end', maxWidth: '86%', backgroundColor: t.colors.accent, borderRadius: t.radius.lg, paddingHorizontal: t.space[4], paddingVertical: t.space[3] },
  phone: { borderRadius: t.radius.xl, borderWidth: 1, borderColor: t.colors.border, padding: t.space[4], paddingTop: t.space[6], paddingBottom: t.space[6], gap: t.space[3], minHeight: 300, overflow: 'hidden' },
  note: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], padding: t.space[4], borderRadius: t.radius.lg, backgroundColor: t.colors['surface-raised'] },
  noteIcon: { width: 36, height: 36, borderRadius: t.radius.sm, backgroundColor: t.colors.accent, alignItems: 'center', justifyContent: 'center' },
  ready: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingHorizontal: t.space[2] },
}));
