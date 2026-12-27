import React, { useEffect } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  withSpring,
  withDelay,
  Easing,
} from 'react-native-reanimated';
import type { Lecture } from '@/types/lecture';
import { formatDuration } from '@/utils/time';
import { isBackendConfigured } from '@/services/lecture-api';
import { lectureTitle } from './lecture-card';
import { useSchoolWords } from '@/context/school-words-context';
import { capital, reword } from '@/utils/school-words';
import { makeStyles, useTheme } from '@/theme';

type StepState = 'done' | 'active' | 'pending';

function Spinner() {
  const { colors } = useTheme();
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withTiming(1, { duration: 1000, easing: Easing.linear }), -1, false);
  }, []);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value * 360}deg` }] }));
  return (
    <Animated.View style={style}>
      <Ionicons name="reload" size={14} color={colors.text} />
    </Animated.View>
  );
}

function Step({
  state,
  title,
  desc,
  progress,
  last,
}: {
  state: StepState;
  title: string;
  desc: string;
  progress?: number;
  last?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={[styles.step, state === 'pending' && { opacity: 0.5 }]}>
      <View style={styles.stepRail}>
        {state === 'done' ? (
          <View style={styles.iconDone}>
            <Ionicons name="checkmark" size={14} color={colors.success} />
          </View>
        ) : state === 'active' ? (
          <View style={styles.iconActive}>
            <Spinner />
          </View>
        ) : (
          <View style={styles.iconPending} />
        )}
        {!last && <View style={[styles.rail, state === 'done' && styles.railDone]} />}
      </View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepDesc}>{desc}</Text>
        {state === 'active' && progress !== undefined && (
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${Math.round(Number(progress) * 100)}%` }]} />
          </View>
        )}
      </View>
    </View>
  );
}

/** Uploading + processing screen for a lecture. */
export function ProcessingView({ lecture }: { lecture: Lecture }) {
  const school = useSchoolWords();
  const styles = useStyles();
  const uploading = lecture.status === 'uploading';
  const p = lecture.progress;
  // When the real backend is used we don't get processing progress.
  const transcribing = !uploading && (p === undefined || p < 0.5);

  const words = lecture.liveTranscript?.reduce((n, s) => n + s.text.split(/\s+/).filter(Boolean).length, 0) ?? 0;
  // Transcribed live on the phone: the transcript is already done; only the notes are being made.
  const steps: { state: StepState; title: string; desc: string; progress?: number }[] = lecture.liveTranscript ? [
    {
      state: 'done',
      title: 'Saved on your phone',
      desc: `${formatDuration(lecture.durationSeconds)} recorded, kept safely even if you go offline.`,
    },
    {
      state: 'done',
      title: `Transcript ready · ${words.toLocaleString()} words`,
      desc: lecture.transcribedByZuri
        ? 'Made from your recording. You can read it as soon as the notes are done.'
        : 'Written live while you recorded. You can read it as soon as the notes are done.',
    },
    {
      state: uploading ? 'active' : 'done',
      title: uploading ? 'Sending the transcript to Zuri' : 'Sent to Zuri',
      desc: 'So Zuri’s AI can make your notes.',
    },
    {
      state: uploading ? 'pending' : 'active',
      title: 'Preparing your study notes',
      desc: 'Summary, key concepts, questions and flashcards.',
    },
  ] : [
    {
      state: 'done',
      title: 'Saved on your phone',
      desc: `${formatDuration(lecture.durationSeconds)} of audio, kept safely even if you go offline.`,
    },
    {
      state: uploading ? 'active' : 'done',
      title: uploading ? `Uploading recording · ${Math.round((p ?? 0) * 100)}%` : 'Uploaded',
      desc: 'Sending the audio securely for transcription.',
      progress: uploading ? p ?? 0 : undefined,
    },
    {
      state: uploading ? 'pending' : transcribing ? 'active' : 'done',
      title: `Transcribing the ${school.lecture}`,
      desc: 'Turning speech into a timestamped transcript.',
    },
    {
      state: uploading || transcribing ? 'pending' : 'active',
      title: 'Preparing your study notes',
      desc: 'Summary, key concepts, questions and flashcards.',
    },
  ];

  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <Text style={styles.eyebrow}>{uploading ? 'UPLOADING' : 'PROCESSING'}</Text>
      <Text style={styles.heading}>Working on your {lecture.courseCode} {school.lecture}</Text>
      <Text style={styles.sub}>
        {lecture.liveTranscript ? 'This usually takes under a minute.' : `A long ${school.lecture} can take several minutes.`} You can leave this screen; we'll keep going while the app is open.
      </Text>

      <View style={styles.card}>
        {steps.map((s, i) => (
          <Step key={s.title} {...s} last={i === steps.length - 1} />
        ))}
      </View>

      {!isBackendConfigured && (
        <Text style={styles.note}>
          {capital(school.lecture)} processing is switched off in this build, so this recording is only saved on your phone.
        </Text>
      )}
    </ScrollView>
  );
}

/** Shown when processing failed. */
export function FailedView({
  lecture,
  onRetry,
  onDelete,
}: {
  lecture: Lecture;
  onRetry: () => void;
  onDelete: () => void;
}) {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <View style={[styles.bigIcon, { backgroundColor: colors['danger-container'] }]}>
        <Ionicons name="cloud-offline-outline" size={30} color={colors.danger} />
      </View>
      <Text style={[styles.heading, { textAlign: 'center' }]}>We couldn't finish this {words.lecture}</Text>
      <Text style={[styles.sub, { textAlign: 'center' }]}>
        {reword(lecture.error ?? 'Something went wrong.', words)} Your recording is still saved on this phone.
      </Text>
      <Pressable style={({ pressed }) => [styles.primary, pressed && styles.pressed]} onPress={onRetry}>
        <Ionicons name="refresh" size={18} color={colors['on-primary']} />
        <Text style={styles.primaryText}>Try again</Text>
      </Pressable>
      <Pressable style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} onPress={onDelete}>
        <Text style={styles.secondaryText}>Delete recording</Text>
      </Pressable>
    </ScrollView>
  );
}

/** "Lecture processing complete" screen, shown once per lecture. */
export function CompleteView({ lecture, onOpen }: { lecture: Lecture; onOpen: () => void }) {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const pop = useSharedValue(0);
  const rise = useSharedValue(0);
  useEffect(() => {
    pop.value = withSpring(1, { damping: 10, stiffness: 160 });
    rise.value = withDelay(250, withTiming(1, { duration: 600, easing: Easing.out(Easing.cubic) }));
  }, []);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const riseStyle = useAnimatedStyle(() => ({
    opacity: rise.value,
    transform: [{ translateY: (1 - rise.value) * 24 }],
  }));

  const a = lecture.analysis;
  const stats = [
    { icon: 'document-text-outline' as const, value: formatDuration(lecture.durationSeconds), label: 'transcribed' },
    { icon: 'bulb-outline' as const, value: String(a?.concepts.length ?? 0), label: 'key concepts' },
    { icon: 'help-circle-outline' as const, value: String(a?.questions.length ?? 0), label: 'questions' },
    { icon: 'albums-outline' as const, value: String(a?.flashcards.length ?? 0), label: 'flashcards' },
  ];

  return (
    <ScrollView contentContainerStyle={[styles.wrap, { alignItems: 'center' }]}>
      <Animated.View style={[styles.bigIcon, { backgroundColor: colors['success-container'] }, popStyle]}>
        <Ionicons name="checkmark" size={34} color={colors.success} />
      </Animated.View>
      <Animated.View style={[{ width: '100%', alignItems: 'center' }, riseStyle]}>
        <Text style={styles.eyebrow}>{words.lecture.toUpperCase()} READY</Text>
        <Text style={[styles.heading, { textAlign: 'center' }]}>{lectureTitle(lecture, words)}</Text>
        <Text style={[styles.sub, { textAlign: 'center' }]}>
          {lecture.courseCode} · {lecture.courseTitle}
        </Text>
        <View style={styles.statsGrid}>
          {stats.map((s) => (
            <View key={s.label} style={styles.stat}>
              <Ionicons name={s.icon} size={18} color={colors['accent-text']} />
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>
        <Pressable style={({ pressed }) => [styles.primary, { width: '100%' }, pressed && styles.pressed]} onPress={onOpen}>
          <Text style={styles.primaryText}>Open {words.lecture}</Text>
          <Ionicons name="arrow-forward" size={18} color={colors['on-primary']} />
        </Pressable>
      </Animated.View>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: {
    padding: t.space[6],
    paddingBottom: t.space[12],
    maxWidth: 520,
    width: '100%',
    alignSelf: 'center',
  },
  eyebrow: { ...t.type.eyebrow,
    color: t.colors['accent-text'],
    marginBottom: t.space[2],
  },
  heading: { ...t.type['title-1'],
    color: t.colors.text,
    marginBottom: t.space[2],
  },
  sub: { ...t.type.callout,
    color: t.colors['text-muted'],
    marginBottom: t.space[6],
  },
  card: {
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: t.space[5],
   boxShadow: t.shadows.card },
  step: {
    flexDirection: 'row',
    gap: t.space[4],
  },
  stepRail: {
    alignItems: 'center',
    width: 26,
  },
  rail: {
    flex: 1,
    width: 2,
    backgroundColor: t.colors.border,
    marginVertical: t.space[1],
    minHeight: 18,
  },
  railDone: {
    backgroundColor: t.colors['success-container'],
  },
  iconDone: {
    width: 26,
    height: 26,
    borderRadius: t.radius.full,
    backgroundColor: t.colors['success-container'],
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconActive: {
    width: 26,
    height: 26,
    borderRadius: t.radius.full,
    borderWidth: 1.5,
    borderColor: t.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPending: {
    width: 26,
    height: 26,
    borderRadius: t.radius.full,
    borderWidth: 1.5,
    borderColor: t.colors['text-subtle'],
  },
  stepBody: {
    flex: 1,
    paddingBottom: t.space[5],
  },
  stepTitle: { ...t.type.subhead,
    color: t.colors.text,
    marginTop: t.space[1],
  },
  stepDesc: { ...t.type.footnote,
    color: t.colors['text-subtle'],
    marginTop: 2,
  },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: t.colors['surface-sunken'],
    marginTop: t.space[3],
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: t.colors.accent,
  },
  note: { ...t.type.footnote,
    color: t.colors['text-subtle'],
    textAlign: 'center',
    marginTop: t.space[5],
  },
  bigIcon: {
    width: 72,
    height: 72,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: t.space[5],
    marginTop: t.space[6],
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space[3],
    width: '100%',
    marginBottom: t.space[6],
  },
  stat: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: t.space[4],
    gap: t.space[1],
   boxShadow: t.shadows.card },
  statValue: { ...t.type['title-1'],
    color: t.colors.text,
    marginTop: t.space[1],
  },
  statLabel: { ...t.type.footnote,
    color: t.colors['text-subtle'],
  },
  primary: {
    height: 54,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[3],
    marginBottom: t.space[3],
  },
  primaryText: { ...t.type.subhead,
    color: t.colors['on-primary'],
  },
  secondary: {
    height: 54,
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryText: { ...t.type.subhead,
    color: t.colors.danger,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
}));

/** Saved on the phone, not on Zuri yet: carries on by itself (offline, or the recording is still uploading). */
export function WaitingView({ lecture }: { lecture: Lecture }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <ScrollView contentContainerStyle={styles.wrap}>
      <View style={[styles.bigIcon, { backgroundColor: colors['surface-sunken'] }]}>
        <Ionicons name="cloud-offline-outline" size={30} color={colors['text-muted']} />
      </View>
      <Text style={[styles.heading, { textAlign: 'center' }]}>Waiting to upload</Text>
      <Text style={[styles.sub, { textAlign: 'center' }]}>
        Your {formatDuration(lecture.durationSeconds)} {lecture.courseCode} recording is safe on this phone. Once it’s on
        Zuri, your transcript and notes are made automatically.
      </Text>
    </ScrollView>
  );
}
