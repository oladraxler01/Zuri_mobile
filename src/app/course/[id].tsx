import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, StatusBar, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { FEATURES } from '@/constants/features';
import { useZuriFonts } from '@/hooks/use-zuri-fonts';
import { useAcademic, type TimetableSlot } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { LectureCard } from '@/components/lecture/lecture-card';
import { EmptyState } from '@/components/states/state-view';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { MaterialCard } from '@/components/materials/material-card';
import { AssessmentCard } from '@/components/planner/assessment-card';
import { pickAndUploadMaterial } from '@/utils/pick-material';
import { useProgress } from '@/context/progress-context';
import { courseMastery, overallMastery } from '@/utils/mastery';
import { CourseTopics, ActivityList, activityFor } from '@/components/course/course-topics';
import { WeakTopicsFromZuri } from '@/components/academic/from-zuri';
import { MasteryMap } from '@/components/academic/mastery-map';
import { ClassEditorSheet } from '@/components/academic/class-editor-sheet';
import { meetingPlatform, openMeeting } from '@/utils/meeting-link';
import { describeStart, formatDuration, upcomingClasses } from '@/utils/time';
import { makeStyles, useTheme } from '@/theme';

const TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'schedule', label: 'Schedule' },
  { key: 'lectures', label: 'Lectures' },
  { key: 'materials', label: 'Materials' },
  { key: 'assessments', label: 'Assessments' },
  { key: 'topics', label: 'Topics' },
  { key: 'activity', label: 'Activity' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

const DAY_ORDER: TimetableSlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAME: Record<TimetableSlot['day'], string> = {
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
  Sat: 'Saturday',
  Sun: 'Sunday',
};

export default function CourseDetailScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string; tab?: string }>();
  const [fontsLoaded] = useZuriFonts();
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { assessments } = usePlanner();
  const courseMaterials = materials.filter((m) => m.courseId === params.id).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  const courseAssessments = assessments.filter((a) => a.courseId === params.id).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const nextDue = courseAssessments.find((a) => a.status !== 'done' && new Date(a.dueAt) > new Date());
  const { events } = useProgress();
  const mastery = useMemo(() => courseMastery(params.id, lectures, materials, events), [params.id, lectures, materials, events]);
  const overall = overallMastery(mastery);
  const answers = events.filter((e) => e.courseId === params.id && e.type === 'quiz-answer');
  const activity = useMemo(
    () => activityFor({ lectures, materials, assessments, events }, params.id),
    [lectures, materials, assessments, events, params.id]
  );

  const course = state.courses.find((c) => c.id === params.id);
  const [tab, setTab] = useState<TabKey>(
    TABS.some((t) => t.key === params.tab) ? (params.tab as TabKey) : 'overview'
  );
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<TimetableSlot | undefined>(undefined);
  const tabRowRef = useRef<ScrollViewInstance>(null);
  const tabX = useRef<Partial<Record<TabKey, number>>>({});
  const touch = useRef<{ x: number; y: number } | null>(null);
  // Keep the chosen tab in view in the tab row.
  useEffect(() => {
    const x = tabX.current[tab];
    if (x !== undefined) tabRowRef.current?.scrollTo({ x: Math.max(0, x - 40), animated: true });
  }, [tab]);

  const slots = useMemo(
    () =>
      state.timetable
        .filter((s) => s.courseId === params.id)
        .sort((a, b) => DAY_ORDER.indexOf(a.day) - DAY_ORDER.indexOf(b.day)),
    [state.timetable, params.id]
  );
  const courseLectures = useMemo(
    () => lectures.filter((l) => l.courseId === params.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [lectures, params.id]
  );
  const next = upcomingClasses(slots)[0];
  const latest = courseLectures[0];
  const totalSeconds = courseLectures.reduce((s, l) => s + l.durationSeconds, 0);

  // Topics covered = unique concepts across this course's processed lectures.
  const topics = useMemo(() => {
    const seen = new Map<string, string>();
    courseLectures.forEach((l) =>
      l.analysis?.concepts.forEach((c) => {
        if (!seen.has(c.title.toLowerCase())) seen.set(c.title.toLowerCase(), c.title);
      })
    );
    return [...seen.values()];
  }, [courseLectures]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/explore' as Href));
  const record = () =>
    router.push({
      pathname: '/lecture-recording',
      params: { courseId: course?.id, courseCode: course?.code, courseTitle: course?.title },
    } as any);

  if (!fontsLoaded) return <View style={styles.container} />;

  if (!course) {
    return (
      <SafeAreaView style={[styles.container, { alignItems: 'center', justifyContent: 'center', gap: 12 }]}>
        <Text style={styles.body}>This course is no longer in your list.</Text>
        <Pressable onPress={goBack} style={styles.outlineBtn}>
          <Text style={styles.outlineBtnText}>Go back</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <Pressable onPress={goBack} hitSlop={10} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Pressable onPress={record} hitSlop={10} style={styles.recordPill} accessibilityLabel="Record a lecture">
          <Ionicons name="mic" size={14} color={colors['on-primary']} />
          <Text style={styles.recordPillText}>Record</Text>
        </Pressable>
      </View>

      {/* Header */}
      <View style={styles.header}>
        <View style={[styles.codePill, { backgroundColor: course.color ?? colors.primary }]}>
          <Text style={styles.codePillText}>{course.code}</Text>
        </View>
        <Text style={styles.title}>{course.title}</Text>
        <Text style={styles.meta}>
          {course.lecturer ?? 'Lecturer not set'} · {course.units} units
        </Text>

        <View style={styles.stats}>
          <Stat value={String(courseLectures.length)} label="lectures" />
          <View style={styles.statDivider} />
          <Stat value={totalSeconds ? formatDuration(totalSeconds) : '0m'} label="recorded" />
          <View style={styles.statDivider} />
          <Stat value={String(slots.length)} label="classes / week" />
        </View>

        <Pressable
          style={({ pressed }) => [styles.askCard, pressed && styles.pressed]}
          onPress={() => router.push({ pathname: '/ask', params: { courseId: course.id } } as Href)}
          accessibilityRole="button"
          accessibilityLabel={`Ask Zuri about ${course.code}`}
        >
          <View style={styles.askIcon}>
            <Ionicons name="sparkles" size={18} color={colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.askTitle}>Ask Zuri about {course.code}</Text>
            <Text style={styles.askSub}>Answers from your lectures and notes for this course</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors['on-primary']} />
        </Pressable>
      </View>

      <ScrollView ref={tabRowRef} horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={styles.tabs} accessibilityRole="tablist">
        {TABS.map((t) => (
          <Pressable
            key={t.key}
            onLayout={(e) => (tabX.current[t.key] = e.nativeEvent.layout.x)}
            onPress={() => setTab(t.key)}
            style={[styles.tab, tab === t.key && styles.tabOn]}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === t.key }}
          >
            <Text style={[styles.tabText, tab === t.key && { color: colors['on-primary'] }]}>{t.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        onTouchStart={(e) => (touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
        onTouchEnd={(e) => {
          const start = touch.current;
          touch.current = null;
          if (!start) return;
          const dx = e.nativeEvent.pageX - start.x;
          const dy = e.nativeEvent.pageY - start.y;
          // A clear sideways swipe moves to the next or previous tab.
          if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) {
            const i = TABS.findIndex((t) => t.key === tab);
            const next = TABS[Math.min(TABS.length - 1, Math.max(0, i + (dx < 0 ? 1 : -1)))];
            if (next.key !== tab) setTab(next.key);
          }
        }}
      >
        {tab === 'overview' && (
          <>
            <WeakTopicsFromZuri course={course} />
            <Text style={styles.sectionLabel}>YOUR STANDING</Text>
            <Pressable style={({ pressed }) => [styles.card, pressed && styles.pressed]} onPress={() => setTab('topics')}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={styles.standingBig}>{overall === null ? '—' : `${overall}%`}</Text>
                  <Text style={styles.cardMeta}>{overall === null ? 'Take a lecture quiz to measure mastery' : 'average mastery across tested topics'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors['text-subtle']} />
              </View>
              <View style={styles.standingRow}>
                <Text style={styles.standingItem}>
                  <Text style={styles.standingN}>{mastery.filter((c) => c.level === 'strong').length}</Text> strong
                </Text>
                <Text style={styles.standingItem}>
                  <Text style={styles.standingN}>{mastery.filter((c) => c.level === 'weak').length}</Text> weak
                </Text>
                <Text style={styles.standingItem}>
                  <Text style={styles.standingN}>{mastery.filter((c) => c.level === 'new').length}</Text> untested
                </Text>
                <Text style={styles.standingItem}>
                  <Text style={styles.standingN}>{answers.length}</Text> answers
                </Text>
              </View>
              {mastery.find((c) => c.level === 'weak') && (
                <Text style={styles.standingHint}>Weakest: {mastery.find((c) => c.level === 'weak')!.concept}</Text>
              )}
            </Pressable>

            <Text style={styles.sectionLabel}>NEXT CLASS</Text>
            {next ? (
              <Pressable
                style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                onPress={() => router.push({ pathname: '/upcoming-lecture', params: { slotId: next.slot.id } } as any)}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{describeStart(next)}</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors['text-subtle']} />
                </View>
                <Text style={styles.cardMeta}>
                  {DAY_NAME[next.slot.day]} · {next.slot.startTime} – {next.slot.endTime}
                </Text>
                <Text style={styles.cardMeta}>{next.slot.venue}</Text>
              </Pressable>
            ) : (
              <View style={styles.card}>
                <Text style={styles.cardMeta}>No classes on your timetable for this course.</Text>
              </View>
            )}

            {nextDue && (
              <>
                <Text style={styles.sectionLabel}>NEXT DEADLINE</Text>
                <AssessmentCard item={nextDue} showCourse={false} />
              </>
            )}

            <Text style={styles.sectionLabel}>LATEST LECTURE</Text>
            {latest ? (
              <>
                <LectureCard lecture={latest} showCourse={false} />
                {latest.analysis && (
                  <Text style={[styles.body, { marginTop: 10 }]} numberOfLines={4}>
                    {latest.analysis.summary}
                  </Text>
                )}
              </>
            ) : (
              <View style={[styles.card, { alignItems: 'center', paddingVertical: 24 }]}>
                <Ionicons name="mic-outline" size={24} color={colors['accent-text']} />
                <Text style={[styles.cardMeta, { textAlign: 'center', marginVertical: 8 }]}>
                  No lectures recorded for {course.code} yet.
                </Text>
                <Pressable style={styles.darkBtn} onPress={record}>
                  <Text style={styles.darkBtnText}>Record the next class</Text>
                </Pressable>
              </View>
            )}

            {topics.length > 0 && (
              <>
                <Text style={styles.sectionLabel}>TOPICS COVERED SO FAR</Text>
                <View style={styles.topicWrap}>
                  {topics.map((t) => (
                    <View key={t} style={styles.topic}>
                      <Text style={styles.topicText}>{t}</Text>
                    </View>
                  ))}
                </View>
              </>
            )}
          </>
        )}

        {tab === 'schedule' && (
          <Pressable
            style={styles.inlineAction}
            onPress={() => {
              setEditingSlot(undefined);
              setEditorOpen(true);
            }}
            accessibilityRole="button"
          >
            <Ionicons name="add-circle-outline" size={18} color={colors.text} />
            <Text style={styles.inlineActionText}>Add a class for {course.code}</Text>
          </Pressable>
        )}
        {tab === 'schedule' &&
          (slots.length ? (
            <View style={{ gap: 10 }}>
              {slots.map((s) => (
                <Pressable
                  key={s.id}
                  style={({ pressed }) => [styles.card, styles.slot, pressed && styles.pressed]}
                  onPress={() => router.push({ pathname: '/upcoming-lecture', params: { slotId: s.id } } as any)}
                >
                  <View style={styles.dayBox}>
                    <Text style={styles.dayText}>{s.day.toUpperCase()}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>
                      {s.startTime} – {s.endTime}
                    </Text>
                    <View style={styles.venueRow}>
                      <Ionicons name="location-outline" size={14} color={colors['text-subtle']} />
                      <Text style={styles.cardMeta}>{s.venue}</Text>
                    </View>
                  </View>
                  {s.meetingUrl ? (
                    <Pressable
                      onPress={() => openMeeting(s.meetingUrl!)}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel={`Join the ${s.day} ${s.startTime} class on ${meetingPlatform(s.meetingUrl)}`}
                      style={styles.editSlot}
                    >
                      <Ionicons name="videocam-outline" size={19} color={colors.text} />
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => {
                      setEditingSlot(s);
                      setEditorOpen(true);
                    }}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`Edit the ${s.day} ${s.startTime} class`}
                    style={styles.editSlot}
                  >
                    <Ionicons name="create-outline" size={18} color={colors.text} />
                  </Pressable>
                  <Ionicons name="chevron-forward" size={18} color={colors['text-subtle']} />
                </Pressable>
              ))}
            </View>
          ) : (
            <EmptyState
              compact
              icon="calendar-outline"
              title="No classes scheduled"
              message={`${course.code} isn’t on your timetable yet, so there are no reminders for it.`}
            />
          ))}

        {tab === 'lectures' && (
          <>
            {FEATURES.classmates && (
              <Pressable
                style={styles.inlineAction}
                onPress={() => router.push({ pathname: '/classmates/new', params: { courseId: course.id } } as any)}
                accessibilityRole="button"
              >
                <Ionicons name="people-outline" size={18} color={colors.text} />
                <Text style={styles.inlineActionText}>Missed a lecture? Ask classmates</Text>
              </Pressable>
            )}
            {courseLectures.length ? (
              <View style={{ gap: 10 }}>
                {courseLectures.map((l) => (
                  <LectureCard key={l.id} lecture={l} showCourse={false} />
                ))}
              </View>
            ) : (
              <EmptyState
                compact
                icon="mic-outline"
                title="No lectures yet"
                message={`Record a ${course.code} class to get its transcript, notes and questions here.`}
                primary={{ label: 'Record a lecture', icon: 'mic', onPress: record }}
              />
            )}
          </>
        )}
        {tab === 'materials' && (
          <>
            <Pressable style={styles.inlineAction} onPress={() => pickAndUploadMaterial(course.id)}>
              <Ionicons name="cloud-upload-outline" size={18} color={colors.text} />
              <Text style={styles.inlineActionText}>Upload material</Text>
            </Pressable>
            {courseMaterials.length ? (
              <View style={{ gap: 10 }}>
                {courseMaterials.map((m) => (
                  <MaterialCard key={m.id} m={m} showCourse={false} />
                ))}
              </View>
            ) : (
              <EmptyState
                compact
                icon="folder-open-outline"
                title="No materials yet"
                message={`Upload ${course.code} notes, slides or past questions to study from them.`}
              />
            )}
          </>
        )}

        {tab === 'topics' && (
          <>
            <MasteryMap course={course} />
            <CourseTopics concepts={mastery} onRecord={record} courseId={course.id} />
          </>
        )}

        {tab === 'activity' && <ActivityList items={activity} />}

        {tab === 'assessments' && (
          <>
            <Pressable
              style={styles.inlineAction}
              onPress={() => router.push({ pathname: '/assessment/edit', params: { courseId: course.id } } as any)}
            >
              <Ionicons name="add" size={18} color={colors.text} />
              <Text style={styles.inlineActionText}>Add assignment, test or exam</Text>
            </Pressable>
            {courseAssessments.length ? (
              <View style={{ gap: 10 }}>
                {courseAssessments.map((a) => (
                  <AssessmentCard key={a.id} item={a} showCourse={false} />
                ))}
              </View>
            ) : (
              <EmptyState compact icon="calendar-outline" title="Nothing due" message={`No assignments or exams added for ${course.code}.`} />
            )}
          </>
        )}
      </ScrollView>
      <ClassEditorSheet
        visible={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          setEditingSlot(undefined);
        }}
        slot={editingSlot}
        defaultCourseId={course.id}
        defaultDay={editingSlot?.day ?? 'Mon'}
      />
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  editSlot: { padding: t.space[2], marginRight: t.space[1] },
  askCard: {
    marginTop: t.space[4],
    marginBottom: t.space[3],
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    backgroundColor: t.colors.primary,
    borderRadius: t.radius.md,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[3],
  },
  askIcon: {
    width: 34,
    height: 34,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  askTitle: { ...t.type.subhead, color: t.colors['on-primary'] },
  askSub: { ...t.type.caption, color: t.colors['text-on-inverse-muted'], marginTop: 2 },
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space[5],
  },
  recordPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    backgroundColor: t.colors.primary,
    borderRadius: t.radius.full,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2],
  },
  recordPillText: { ...t.type.caption, color: t.colors['on-primary'] },
  header: { paddingHorizontal: t.space[5], paddingBottom: t.space[4], maxWidth: 640, width: '100%', alignSelf: 'center' },
  codePill: { alignSelf: 'flex-start', borderRadius: t.radius.sm, paddingHorizontal: t.space[3], paddingVertical: t.space[1], marginBottom: t.space[3] },
  codePillText: { ...t.type.caption, color: t.colors['on-primary'] },
  title: { ...t.type['title-1'], color: t.colors.text },
  meta: { ...t.type.footnote, color: t.colors['text-subtle'], marginTop: t.space[2] },
  stats: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    paddingVertical: t.space[4],
    marginTop: t.space[4],
   boxShadow: t.shadows.card },
  statDivider: { width: 1, height: 28, backgroundColor: t.colors.border },
  statValue: { ...t.type['title-2'], color: t.colors.text },
  statLabel: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: 2 },
  tabs: {
    flexDirection: 'row',
    gap: t.space[2],
    paddingHorizontal: t.space[5],
    paddingBottom: t.space[3],
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
  },
  tab: { paddingHorizontal: t.space[4], paddingVertical: t.space[2], borderRadius: t.radius.full },
  standingBig: { ...t.type['title-1'], color: t.colors.text },
  standingRow: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[4], marginTop: t.space[3], paddingTop: t.space[3], borderTopWidth: 1, borderTopColor: t.colors.border },
  standingItem: { ...t.type.footnote, color: t.colors['text-subtle'] },
  standingN: { fontFamily: 'Inter_600SemiBold', color: t.colors.text },
  standingHint: { ...t.type.caption, color: t.colors.danger, marginTop: t.space[2] },
  inlineAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
    height: 46,
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    borderStyle: 'dashed',
    marginBottom: t.space[3],
  },
  inlineActionText: { ...t.type.subhead, color: t.colors.text },
  tabOn: { backgroundColor: t.colors.primary },
  tabText: { ...t.type.caption, color: t.colors['text-muted'] },
  scroll: { padding: t.space[5], paddingBottom: t.space[12], maxWidth: 640, width: '100%', alignSelf: 'center' },
  sectionLabel: { ...t.type.eyebrow,
    color: t.colors['text-subtle'],
    marginTop: t.space[5],
    marginBottom: t.space[3],
  },
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4] , boxShadow: t.shadows.card },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { ...t.type.headline, color: t.colors.text },
  cardMeta: { ...t.type.footnote, color: t.colors['text-subtle'], marginTop: 2 },
  body: { ...t.type.callout, color: t.colors['text-muted'] },
  darkBtn: { backgroundColor: t.colors.primary, borderRadius: t.radius.md, paddingHorizontal: t.space[5], paddingVertical: t.space[3] },
  darkBtnText: { ...t.type.subhead, color: t.colors['on-primary'] },
  outlineBtn: { borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radius.md, paddingHorizontal: t.space[5], paddingVertical: t.space[3] },
  outlineBtnText: { fontFamily: 'Inter_600SemiBold', color: t.colors.text },
  topicWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  topic: { backgroundColor: t.colors['surface-sunken'], borderRadius: t.radius.full, paddingHorizontal: t.space[3], paddingVertical: t.space[2] },
  topicText: { ...t.type.caption, color: t.colors.text },
  slot: { flexDirection: 'row', alignItems: 'center', gap: t.space[4] },
  dayBox: {
    width: 48,
    height: 48,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: { ...t.type.caption, color: t.colors['on-tint'] },
  venueRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  emptyText: { ...t.type.footnote, color: t.colors['text-subtle'], textAlign: 'center', marginTop: t.space[6] },
}));
