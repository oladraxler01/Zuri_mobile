import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { meetingPlatform, openMeeting } from '@/utils/meeting-link';
import { useZuriFonts } from '@/hooks/use-zuri-fonts';
import { useAcademic } from '@/context/academic-context';
import { ClassChangeCard } from '@/components/academic/class-change';
import { useLectures } from '@/context/lectures-context';
import { describeStart, nextOccurrence, upcomingClasses } from '@/utils/time';
import { lectureTitle } from '@/components/lecture/lecture-card';
import { useSchoolWords } from '@/context/school-words-context';
import { makeStyles, useTheme } from '@/theme';

/** Upcoming lecture + preparation from the previous lecture in the same course. */
export default function UpcomingLectureScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ slotId?: string }>();
  const [fontsLoaded] = useZuriFonts();
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const words = useSchoolWords();

  // Re-render every 30s so the countdown stays current.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  const slot = state.timetable.find((s) => s.id === params.slotId) ?? upcomingClasses(state.timetable, now)[0]?.slot;
  const occ = slot ? nextOccurrence(slot, now) : undefined;
  const course = state.courses.find((c) => c.id === slot?.courseId);

  const previous = lectures
    .filter((l) => l.courseId === slot?.courseId && l.status === 'ready' && l.analysis)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as Href));
  const record = () =>
    router.push({
      pathname: '/lecture-recording',
      params: { courseId: course?.id, courseCode: slot?.courseCode, courseTitle: course?.title },
    } as any);

  if (!fontsLoaded) return <View style={styles.container} />;

  if (!slot || !occ) {
    return (
      <SafeAreaView style={[styles.container, { alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 }]}>
        <Ionicons name="calendar-outline" size={30} color={colors['text-subtle']} />
        <Text style={styles.body}>No classes on your timetable yet.</Text>
        <Pressable onPress={goBack} style={styles.outlineBtn}>
          <Text style={styles.outlineBtnText}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const when = describeStart(occ, now);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <View style={styles.topBar}>
        <Pressable onPress={goBack} hitSlop={10} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>Upcoming lecture</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        {/* Hero */}
        <View style={styles.hero}>
          <View style={[styles.whenPill, occ.inProgress && { backgroundColor: colors['danger-container'] }]}>
            {occ.inProgress && <View style={styles.liveDot} />}
            <Text style={[styles.whenText, occ.inProgress && { color: colors.danger }]}>{when.toUpperCase()}</Text>
          </View>
          <Text style={styles.code}>{slot.courseCode}</Text>
          <Text style={styles.title}>{course?.title ?? 'Course'}</Text>

          <View style={styles.facts}>
            <Fact icon="time-outline" text={`${slot.startTime} – ${slot.endTime}`} />
            <Fact icon="location-outline" text={slot.venue} />
            {course?.lecturer && <Fact icon="person-outline" text={course.lecturer} />}
          </View>
        </View>

        {/* Cancelled / moved this week (server reminders follow it) */}
        <ClassChangeCard slot={slot} course={course} date={occ.start} />

        {/* Preparation */}
        <Text style={styles.sectionLabel}>PREPARE IN 5 MINUTES</Text>
        {previous?.analysis ? (
          <>
            <Pressable
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
              onPress={() => router.push(`/lecture/${previous.id}` as Href)}
            >
              <Text style={styles.cardEyebrow}>LAST TIME IN {slot.courseCode}</Text>
              <Text style={styles.cardTitle}>{lectureTitle(previous, words)}</Text>
              <Text style={styles.cardBody} numberOfLines={4}>
                {previous.analysis.summary}
              </Text>
              <View style={styles.linkRow}>
                <Text style={styles.linkText}>Open lecture</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.text} />
              </View>
            </Pressable>

            {previous.analysis.knowledgeGap && (
              <View style={[styles.card, styles.gapCard]}>
                <Text style={[styles.cardEyebrow, { color: colors.danger }]}>REVISIT BEFORE CLASS</Text>
                <Text style={styles.cardTitle}>{previous.analysis.knowledgeGap.concept}</Text>
                <Text style={styles.cardBody}>{previous.analysis.knowledgeGap.reason}</Text>
              </View>
            )}

            <View style={styles.quickRow}>
              <QuickAction
                icon="albums-outline"
                label={`${previous.analysis.flashcards.length} flashcards`}
                onPress={() => router.push({ pathname: '/lecture/[id]', params: { id: previous.id, tab: 'overview' } } as any)}
              />
              <QuickAction
                icon="help-circle-outline"
                label={`${previous.analysis.questions.length}-question quiz`}
                onPress={() => router.push({ pathname: '/lecture/[id]', params: { id: previous.id, tab: 'questions' } } as any)}
              />
            </View>
          </>
        ) : (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Nothing to review yet</Text>
            <Text style={styles.cardBody}>
              Record this class and next time you'll see a recap, the concept to revisit, and flashcards here.
            </Text>
          </View>
        )}

        <Text style={styles.sectionLabel}>BEFORE YOU START</Text>
        <View style={styles.card}>
          {['Arrive early and sit near the front.', 'Charge your phone; long lectures use battery.', 'Keep Zuri open for live text while recording.'].map(
            (tip) => (
              <View key={tip} style={styles.tip}>
                <Ionicons name="checkmark-circle-outline" size={18} color={colors.success} />
                <Text style={styles.tipText}>{tip}</Text>
              </View>
            )
          )}
        </View>
      </ScrollView>

      <View style={styles.footer}>
        {slot.meetingUrl ? (
          <Pressable
            style={({ pressed }) => [styles.joinBtn, pressed && styles.pressed]}
            onPress={() => openMeeting(slot.meetingUrl!)}
            accessibilityRole="button"
          >
            <Ionicons name="videocam" size={18} color={colors.text} />
            <Text style={styles.joinBtnText}>Join on {meetingPlatform(slot.meetingUrl)}</Text>
          </Pressable>
        ) : null}
        <Pressable style={({ pressed }) => [styles.recordBtn, pressed && styles.pressed]} onPress={record}>
          <Ionicons name="mic" size={18} color={colors['on-primary']} />
          <Text style={styles.recordBtnText}>{occ.inProgress ? 'Record now' : 'Record this lecture'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

function Fact({ icon, text }: { icon: any; text: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.fact}>
      <Ionicons name={icon} size={16} color={colors['text-muted']} />
      <Text style={styles.factText}>{text}</Text>
    </View>
  );
}

function QuickAction({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable style={({ pressed }) => [styles.quick, pressed && styles.pressed]} onPress={onPress}>
      <Ionicons name={icon} size={20} color={colors.text} />
      <Text style={styles.quickText}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space[5],
  },
  topTitle: { ...t.type['title-2'], color: t.colors.text, flex: 1, marginLeft: t.space[3] },
  scroll: { padding: t.space[5], paddingBottom: t.space[8], maxWidth: 640, width: '100%', alignSelf: 'center' },
  hero: {
    backgroundColor: t.colors['surface-inverse'],
    borderRadius: t.radius.lg,
    padding: t.space[6],
  },
  whenPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    alignSelf: 'flex-start',
    backgroundColor: t.colors.tint,
    borderRadius: t.radius.full,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[1],
    marginBottom: t.space[4],
  },
  liveDot: { width: 7, height: 7, borderRadius: t.radius.full, backgroundColor: t.colors.danger },
  whenText: { ...t.type.eyebrow, color: t.colors['on-tint'] },
  code: { ...t.type.caption, color: t.colors.accent },
  title: { ...t.type['title-1'], color: t.colors['text-on-inverse'], marginTop: t.space[1] },
  facts: { marginTop: t.space[4], gap: t.space[2] },
  fact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    backgroundColor: t.colors['surface-raised'],
    alignSelf: 'flex-start',
    borderRadius: t.radius.md,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[2],
  },
  factText: { ...t.type.caption, color: t.colors.text },
  sectionLabel: { ...t.type.eyebrow,
    color: t.colors['text-subtle'],
    marginTop: t.space[6],
    marginBottom: t.space[3],
  },
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4], marginBottom: t.space[3] , boxShadow: t.shadows.card },
  gapCard: { backgroundColor: t.colors['danger-container'], borderColor: t.colors['danger-container'] },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  cardEyebrow: { ...t.type.eyebrow, color: t.colors['accent-text'], marginBottom: t.space[1] },
  cardTitle: { ...t.type['title-2'], color: t.colors.text, marginBottom: t.space[1] },
  cardBody: { ...t.type.footnote, color: t.colors['text-muted'] },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], marginTop: t.space[3] },
  linkText: { ...t.type.subhead, color: t.colors.text, textDecorationLine: 'underline' },
  quickRow: { flexDirection: 'row', gap: t.space[3] },
  quick: {
    flex: 1,
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: t.space[4],
    gap: t.space[2],
   boxShadow: t.shadows.card },
  quickText: { ...t.type.subhead, color: t.colors.text },
  tip: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingVertical: t.space[1] },
  tipText: { ...t.type.footnote, flex: 1, color: t.colors['text-muted'] },
  body: { ...t.type.callout, color: t.colors['text-muted'], textAlign: 'center' },
  outlineBtn: { borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radius.md, paddingHorizontal: t.space[5], paddingVertical: t.space[3] },
  outlineBtnText: { fontFamily: 'Inter_600SemiBold', color: t.colors.text },
  footer: { padding: t.space[4], paddingHorizontal: t.space[5], borderTopWidth: 1, borderTopColor: t.colors.border, backgroundColor: t.colors.surface },
  recordBtn: {
    height: 54,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[3],
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  joinBtn: {
    height: 54,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.tint,
    borderWidth: 1,
    borderColor: t.colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
    marginBottom: t.space[3],
  },
  joinBtnText: { ...t.type.subhead, color: t.colors.text },
  recordBtnText: { ...t.type.subhead, color: t.colors['on-primary'] },
}));
