import React, { useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { ZuriFonts } from '@/constants/zuri-theme';
import { UI } from '@/constants/zuri-ui';
import { useLecturer } from '@/context/lecturer-context';
import { useLectures } from '@/context/lectures-context';
import { ScreenShell, Panel, Grid, StatTile, Divider, InfoNote } from '@/components/dashboard';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/states/state-view';
import { courseConcepts } from '@/utils/lecturer';
import { ClassSignals } from '@/components/lecturer/class-signals';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';

/** Class intelligence for one course: only real figures (course, lectures, struggle signals). */
export default function LecturerInsightsScreen() {
  const words = useSchoolWords();
  const params = useLocalSearchParams<{ courseId?: string }>();
  const { courses } = useLecturer();
  const { lectures } = useLectures();
  const [courseId, setCourseId] = useState(params.courseId ?? courses[0]?.id);
  const course = courses.find((c) => c.id === courseId) ?? courses[0];

  if (!course) {
    return (
      <ScreenShell eyebrow="CLASS INTELLIGENCE" title="Insights">
        <EmptyState icon="analytics-outline" title={`No ${words.courses} yet`} message={`Add the ${words.courses} you teach to see how each class is doing.`} />
      </ScreenShell>
    );
  }

  const recorded = lectures.filter((l) => l.courseId === course.id);
  const concepts = courseConcepts(course.id, lectures);

  return (
    <ScreenShell eyebrow="CLASS INTELLIGENCE" title="Insights">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {courses.map((c) => (
          <Chip key={c.id} label={c.code} on={c.id === course.id} onPress={() => setCourseId(c.id)} />
        ))}
      </ScrollView>

      <Panel>
        <Text style={styles.overviewTitle}>
          {course.code} · {course.title}
        </Text>
      </Panel>

      <Grid min={150}>
        <StatTile label="Students" value={`${course.cohortSize}`} icon="people-outline" />
        <StatTile label={`${capital(words.lectures)} recorded`} value={`${recorded.length}`} icon="mic-outline" />
        <StatTile label="Topics covered" value={`${concepts.length}`} icon="bulb-outline" />
      </Grid>

      <ClassSignals courseCode={course.code} />

      <Panel title={`Topics from your ${words.lectures}`} subtitle={`Concepts Zuri found in your recorded ${words.lectures}`}>
        {concepts.length ? (
          concepts.slice(0, 12).map((t, idx) => (
            <View key={t}>
              {idx > 0 && <Divider />}
              <Text style={styles.topic}>{t}</Text>
            </View>
          ))
        ) : (
          <Text style={styles.muted}>Record a {words.lecture} for {course.code} and its topics appear here.</Text>
        )}
        <Pressable
          style={styles.link}
          onPress={() => router.push({ pathname: '/teach/revision/[id]', params: { id: 'new', courseId: course.id } } as any)}
        >
          <Text style={styles.linkText}>Create a revision pack →</Text>
        </Pressable>
      </Panel>

      <InfoNote text="Engagement over time, grades and per-student progress aren't available yet. Zuri only shows figures that come from your real class." />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  overviewTitle: { fontFamily: ZuriFonts.headlineMd, fontSize: 19, color: UI.ink },
  topic: { fontFamily: ZuriFonts.bodyMedium, fontSize: 14, color: UI.ink, paddingVertical: 10 },
  muted: { fontFamily: ZuriFonts.bodyRegular, fontSize: 14, color: UI.muted },
  link: { marginTop: 12 },
  linkText: { fontFamily: ZuriFonts.labelSmBold, fontSize: 14, color: UI.amber },
});
