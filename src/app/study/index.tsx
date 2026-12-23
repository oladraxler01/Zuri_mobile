import React, { useMemo } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { useProgress } from '@/context/progress-context';
import { usePlanner } from '@/context/planner-context';
import { ScreenShell, Panel, Grid, StatTile, ListRow, Divider } from '@/components/dashboard';
import { Chip } from '@/components/ui/chip';
import { courseMastery } from '@/utils/mastery';
import { buildStudyPlan, localDateKey } from '@/utils/planner';
import { formatDuration, formatLectureDate } from '@/utils/time';
import { makeStyles, useTheme } from '@/theme';

/** Study hub: start a personalised session, review weak topics, see mastery and history. */
export default function StudyHubScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { events } = useProgress();
  const { assessments } = usePlanner();

  const all = useMemo(
    () => state.courses.flatMap((c) => courseMastery(c.id, lectures, materials, events).map((m) => ({ ...m, course: c }))),
    [state.courses, lectures, materials, events]
  );
  const weak = all.filter((c) => c.level === 'weak' || c.level === 'developing');
  const sessions = events.filter((e) => e.type === 'study-session').sort((a, b) => b.at.localeCompare(a.at));
  const today = localDateKey(new Date());
  const planned = buildStudyPlan(assessments, state.preferences.weeklyStudyHours, 1).filter((b) => b.date === today);
  const minutesThisWeek = sessions
    .filter((s) => Date.now() - new Date(s.at).getTime() < 7 * 86400_000)
    .reduce((n, s) => n + (s.minutes ?? 0), 0);
  const coursesWithContent = state.courses.filter((c) => all.some((m) => m.course.id === c.id));

  return (
    <ScreenShell back eyebrow="STUDY" title="Study" edges={['top', 'bottom']}>
      <Pressable style={styles.hero} onPress={() => router.push('/study/session' as Href)} accessibilityRole="button">
        <View style={{ flex: 1 }}>
          <Text style={styles.heroTag}>PERSONALISED SESSION · ABOUT 10 MIN</Text>
          <Text style={styles.heroTitle}>Start studying</Text>
          <Text style={styles.heroSub}>Questions and flashcards from your lectures, weighted to what you know least.</Text>
        </View>
        <View style={styles.heroBtn}>
          <Ionicons name="play" size={22} color={colors.text} />
        </View>
      </Pressable>

      {weak.length > 0 && (
        <Pressable style={styles.weak} onPress={() => router.push({ pathname: '/study/session', params: { mode: 'weak' } } as any)}>
          <Ionicons name="flag-outline" size={20} color={colors.danger} />
          <View style={{ flex: 1 }}>
            <Text style={styles.weakTitle}>Review {weak.length} weak {weak.length === 1 ? 'topic' : 'topics'}</Text>
            <Text style={styles.weakSub} numberOfLines={1}>
              {weak.slice(0, 3).map((w) => w.concept).join(', ')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors['text-subtle']} />
        </Pressable>
      )}

      {coursesWithContent.length > 0 && (
        <View>
          <Text style={styles.label}>STUDY ONE COURSE</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {coursesWithContent.map((c) => (
              <Chip key={c.id} label={c.code} on={false} onPress={() => router.push({ pathname: '/study/session', params: { courseId: c.id } } as any)} />
            ))}
          </ScrollView>
        </View>
      )}

      <Grid min={150}>
        <StatTile label="Studied this week" value={formatDuration(minutesThisWeek * 60)} icon="time-outline" />
        <StatTile label="Topics strong" value={`${all.filter((c) => c.level === 'strong').length}/${all.length}`} icon="school-outline" />
        <StatTile label="Planned today" value={formatDuration(planned.reduce((n, b) => n + b.minutes, 0) * 60)} icon="calendar-outline" />
      </Grid>

      <Panel>
        <ListRow icon="git-network-outline" title="Concept mastery" subtitle="Every topic, across all courses" onPress={() => router.push('/study/mastery' as Href)} />
        <Divider />
        <ListRow icon="stats-chart-outline" title="Study history" subtitle={sessions[0] ? `Last session ${formatLectureDate(sessions[0].at)}` : 'No sessions yet'} onPress={() => router.push('/study/history' as Href)} />
        <Divider />
        <ListRow icon="calendar-outline" title="This week’s study plan" subtitle="Sessions planned around your deadlines" onPress={() => router.push('/(tabs)/plan' as Href)} />
      </Panel>
    </ScreenShell>
  );
}

const useStyles = makeStyles((t) => ({
  hero: { flexDirection: 'row', alignItems: 'center', gap: t.space[4], backgroundColor: t.colors['surface-inverse'], borderRadius: t.radius.lg, padding: t.space[5] },
  heroTag: { ...t.type.eyebrow, color: t.colors.accent },
  heroTitle: { ...t.type['title-1'], color: t.colors['text-on-inverse'], marginTop: t.space[1] },
  heroSub: { ...t.type.footnote, color: t.colors['text-on-inverse-muted'], marginTop: t.space[1] },
  heroBtn: { width: 56, height: 56, borderRadius: t.radius.full, backgroundColor: t.colors['surface-raised'], alignItems: 'center', justifyContent: 'center' },
  weak: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], backgroundColor: t.colors['danger-container'], borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors['danger-container'], padding: t.space[4] },
  weakTitle: { ...t.type.subhead, color: t.colors.text },
  weakSub: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: 2 },
  label: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginBottom: t.space[2] },
}));
