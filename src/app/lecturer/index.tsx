import React, { useMemo } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLecturer } from '@/context/lecturer-context';
import { useLectures } from '@/context/lectures-context';
import { ScreenShell, Panel, Grid, StatTile, ListRow, Divider, StatusBadge } from '@/components/dashboard';
import { EmptyState } from '@/components/states/state-view';
import { describeStart, upcomingClasses, parseTimeOfDay } from '@/utils/time';
import { teachingTimetable } from '@/utils/lecturer';
import { PlanMessageCard } from '@/components/billing/plan-message-card';
import { useClassSignals } from '@/hooks/use-class-signals';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';
import { makeStyles, useTheme } from '@/theme';

/** Lecturer Today: next class, today's teaching, alerts, class signals, top intervention. */
export default function LecturerTodayScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { profile, courses } = useLecturer();
  const { lectures } = useLectures();

  const timetable = useMemo(() => teachingTimetable(courses), [courses]);
  const upcoming = upcomingClasses(timetable);
  const next = upcoming[0];
  const nextCourse = courses.find((c) => c.id === next?.slot.courseId);
  const today = new Date();
  const todays = upcoming
    .filter((o) => o.start.toDateString() === today.toDateString())
    .sort((a, b) => parseTimeOfDay(a.slot.startTime) - parseTimeOfDay(b.slot.startTime));

  // Real class signals from the server; no invented figures.
  const signals = useClassSignals(courses.map((c) => c.code));
  const students = courses.reduce((n, c) => n + (c.cohortSize || 0), 0);
  const recorded = lectures.filter((l) => courses.some((c) => c.id === l.courseId)).length;
  const alerts = courses
    .map((course) => ({ course, top: signals[course.code]?.[0] }))
    .filter((a): a is { course: typeof a.course; top: NonNullable<typeof a.top> } => !!a.top && a.top.struggling_percentage >= 30)
    .sort((a, b) => b.top.struggling_percentage - a.top.struggling_percentage);
  const worst = alerts[0];

  const hour = today.getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const surname = profile.fullName.trim().split(/\s+/).slice(-1)[0];

  const record = (courseId?: string) => {
    const c = courses.find((x) => x.id === courseId);
    router.push({ pathname: '/lecture-recording', params: c ? { courseId: c.id, courseCode: c.code, courseTitle: c.title } : {} } as any);
  };

  return (
    <ScreenShell
      eyebrow={today.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()}
      title={`${greet}${surname ? `, ${profile.title} ${surname}` : ''}`}
    >
      <PlanMessageCard />
      {!profile.onboarded && (
        <Pressable style={styles.setup} onPress={() => router.push('/onboarding/lecturer-setup' as Href)}>
          <Ionicons name="person-circle-outline" size={20} color={colors['on-tint']} />
          <Text style={styles.setupText}>Finish setting up your teaching profile</Text>
          <Ionicons name="chevron-forward" size={18} color={colors['on-tint']} />
        </Pressable>
      )}

      {next && nextCourse ? (
        <View style={styles.hero}>
          <View style={styles.heroPill}>
            {next.inProgress && <View style={styles.liveDot} />}
            <Text style={styles.heroPillText}>{describeStart(next).toUpperCase()}</Text>
          </View>
          <Text style={styles.heroCode}>{nextCourse.code}</Text>
          <Text style={styles.heroTitle}>{nextCourse.title}</Text>
          <Text style={styles.heroMeta}>
            {next.slot.startTime} – {next.slot.endTime} · {next.slot.venue} · {nextCourse.cohortSize} students
          </Text>
          <View style={styles.heroActions}>
            <Pressable style={styles.heroPrimary} onPress={() => record(nextCourse.id)}>
              <Ionicons name="mic" size={16} color={colors.text} />
              <Text style={styles.heroPrimaryText}>Record {words.lecture}</Text>
            </Pressable>
            <Pressable style={styles.heroGhost} onPress={() => router.push(`/teach/course/${nextCourse.id}` as Href)}>
              <Text style={styles.heroGhostText}>Prepare</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <EmptyState
          compact
          icon="calendar-outline"
          title="No classes scheduled"
          message={`Add weekly ${words.lecture} times to your ${words.courses} to see what's next.`}
          primary={{ label: `Manage ${words.courses}`, onPress: () => router.push('/onboarding/lecturer-setup' as Href) }}
        />
      )}

      <Grid min={300}>
        <Panel title="Today's teaching" subtitle={todays.length ? `${todays.length} ${todays.length === 1 ? 'class' : 'classes'}` : undefined}>
          {todays.length ? (
            todays.map((o, i) => {
              const c = courses.find((x) => x.id === o.slot.courseId);
              return (
                <View key={o.slot.id}>
                  {i > 0 && <Divider />}
                  <ListRow
                    icon="time-outline"
                    title={`${o.slot.startTime} · ${o.slot.courseCode}`}
                    subtitle={`${c?.title ?? ''} · ${o.slot.venue}`}
                    right={o.inProgress ? <StatusBadge status="warning" label="Now" /> : undefined}
                    onPress={() => router.push(`/teach/course/${o.slot.courseId}` as Href)}
                  />
                </View>
              );
            })
          ) : (
            <Text style={styles.muted}>No classes today.</Text>
          )}
        </Panel>

        <Panel title={`${capital(words.course)} alerts`} subtitle="Topics where students are struggling">
          {alerts.length ? (
            alerts.map((a, i) => (
              <View key={a.course.id}>
                {i > 0 && <Divider />}
                <ListRow
                  icon="alert-circle-outline"
                  title={`${a.course.code}: ${a.top.subtopic || a.top.topic}`}
                  subtitle={`${a.top.struggling_percentage}% of students struggling (${a.top.struggling_count})`}
                  onPress={() => router.push({ pathname: '/lecturer/insights', params: { courseId: a.course.id } } as any)}
                />
              </View>
            ))
          ) : (
            <Text style={styles.muted}>
              {courses.length ? 'No struggles reported yet. This fills in as your students use Zuri.' : `Add your ${words.courses} to see class alerts.`}
            </Text>
          )}
        </Panel>
      </Grid>

      <Text style={styles.section}>Your teaching</Text>
      <Grid min={150}>
        <StatTile label={capital(words.courses)} value={`${courses.length}`} icon="library-outline" />
        <StatTile label="Students" value={`${students}`} icon="people-outline" />
        <StatTile label={`${capital(words.lectures)} recorded`} value={`${recorded}`} icon="mic-outline" />
      </Grid>

      {worst && (
        <Panel title="Important intervention">
          <Text style={styles.body}>
            {worst.top.struggling_count} students in {worst.course.code} are struggling with{' '}
            <Text style={styles.bold}>{worst.top.subtopic || worst.top.topic}</Text>.{' '}
            {worst.top.recommendation || 'A short revision pack before the next class usually helps.'}
          </Text>
          <View style={styles.actionsRow}>
            <Pressable
              style={styles.darkBtn}
              onPress={() => router.push({ pathname: '/teach/revision/[id]', params: { id: 'new', courseId: worst.course.id } } as any)}
            >
              <Text style={styles.darkBtnText}>Create revision pack</Text>
            </Pressable>
            <Pressable
              style={styles.outlineBtn}
              onPress={() => router.push({ pathname: '/teach/announcement', params: { courseId: worst.course.id } } as any)}
            >
              <Text style={styles.outlineBtnText}>Message class</Text>
            </Pressable>
          </View>
        </Panel>
      )}
    </ScreenShell>
  );
}

const useStyles = makeStyles((t) => ({
  setup: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], backgroundColor: t.colors.tint, borderRadius: t.radius.md, padding: t.space[4] },
  setupText: { ...t.type.subhead, flex: 1, color: t.colors['on-tint'] },
  hero: { backgroundColor: t.colors['surface-inverse'], borderRadius: t.radius.lg, padding: t.space[5] },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    alignSelf: 'flex-start',
    backgroundColor: t.colors.tint,
    borderRadius: t.radius.full,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[1],
  },
  liveDot: { width: 7, height: 7, borderRadius: t.radius.full, backgroundColor: t.colors.danger },
  heroPillText: { ...t.type.eyebrow, color: t.colors['on-tint'] },
  heroCode: { ...t.type.caption, color: t.colors.accent, marginTop: t.space[4] },
  heroTitle: { ...t.type['title-1'], color: t.colors['text-on-inverse'], marginTop: 2 },
  heroMeta: { ...t.type.footnote, color: t.colors['text-on-inverse-muted'], marginTop: t.space[2] },
  heroActions: { flexDirection: 'row', gap: t.space[3], marginTop: t.space[4] },
  heroPrimary: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.md, paddingHorizontal: t.space[4], paddingVertical: t.space[3] },
  heroPrimaryText: { ...t.type.subhead, color: t.colors.text },
  heroGhost: { borderWidth: 1, borderColor: t.colors['text-on-inverse-muted'], borderRadius: t.radius.lg, paddingHorizontal: t.space[4], paddingVertical: t.space[3] },
  heroGhostText: { ...t.type.subhead, color: t.colors['text-on-inverse'] },
  section: { ...t.type['title-2'], color: t.colors.text, marginTop: t.space[2] },
  muted: { ...t.type.footnote, color: t.colors['text-subtle'] },
  body: { ...t.type.callout, color: t.colors['text-muted'] },
  bold: { fontFamily: 'Inter_600SemiBold', color: t.colors.text },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3], marginTop: t.space[4] },
  darkBtn: { backgroundColor: t.colors.primary, borderRadius: t.radius.md, paddingHorizontal: t.space[4], paddingVertical: t.space[3] },
  darkBtnText: { ...t.type.subhead, color: t.colors['on-primary'] },
  outlineBtn: { borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radius.md, paddingHorizontal: t.space[4], paddingVertical: t.space[3] },
  outlineBtnText: { ...t.type.subhead, color: t.colors.text },
}));
