import React, { useState } from 'react';
import { View, Text, Alert, StyleSheet } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ZuriFonts } from '@/constants/zuri-theme';
import { UI } from '@/constants/zuri-ui';
import { useInstitution } from '@/context/institution-context';
import { ScreenShell, Panel, Grid, StatTile, ListRow, Divider, StatusBadge } from '@/components/dashboard';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/states/state-view';
import { SchoolState } from '@/components/admin/school-state';
import { ClassSignals } from '@/components/lecturer/class-signals';
import { lecturerLabel, setCourseDepartment } from '@/services/school-api';
import { to12h } from '@/services/lecturer-api';

/** One course taught at the school: who teaches it, class times, real class signals, hand-over. */
export default function AdminCourseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { courses, lecturers, reassign, can, hierarchy, reload } = useInstitution();
  const c = courses.find((x) => x.id === id);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);

  const handTo = async (userId: string) => {
    if (!c) return;
    setBusy(true);
    try {
      await reassign(c.id, userId);
      setPicking(false);
    } catch (e: any) {
      Alert.alert('Could not reassign', e?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const departments = (hierarchy?.faculties ?? []).flatMap((f) => f.departments);
  const place = async (departmentId: string | null) => {
    if (!c) return;
    setBusy(true);
    try {
      await setCourseDepartment(c.id, departmentId);
      await reload();
    } catch (e: any) {
      Alert.alert('Couldn’t move the course', e?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const others = lecturers.filter((l) => l.user_id !== c?.lecturer_user_id);

  return (
    <ScreenShell back eyebrow={c ? `${c.code}${c.level ? ` · ${c.level}L` : ''}` : 'COURSE'} title={c?.title || 'Course'} edges={['top', 'bottom']}>
      <SchoolState>
        {!c ? (
          <EmptyState icon="library-outline" title="Course not found" message="It may have been removed by its lecturer." />
        ) : (
          <>
            <Grid min={150}>
              <StatTile label="Enrolled on Zuri" value={`${c.enrolled_count}`} icon="people-outline" />
              <StatTile label="Class size" value={`${c.cohort_size}`} icon="person-add-outline" />
              <StatTile label="Items published" value={`${c.published_items}`} icon="megaphone-outline" />
            </Grid>

            <Panel title="Lecturer" action={can('courses.manage') && others.length ? { label: picking ? 'Cancel' : 'Reassign', onPress: () => setPicking((p) => !p) } : undefined}>
              <View style={styles.row}>
                <Text style={styles.name}>{c.former_staff ? 'No lecturer' : c.lecturer_name || 'Lecturer (no name yet)'}</Text>
                {c.former_staff && <StatusBadge status="critical" label="Left Zuri" />}
              </View>
              {c.former_staff && <Text style={styles.muted}>The lecturer deleted their account. Hand the course and its published work to another lecturer.</Text>}
              {picking && (
                <View style={styles.pick}>
                  {others.map((l) => (
                    <Chip key={l.user_id} label={lecturerLabel(l)} on={false} onPress={() => !busy && handTo(l.user_id)} />
                  ))}
                </View>
              )}
              {!others.length && <Text style={styles.muted}>No other lecturers at your school on Zuri yet.</Text>}
            </Panel>

            <Panel title="Weekly class times">
              {c.slots.length ? (
                c.slots.map((s, i) => (
                  <View key={s.id}>
                    {i > 0 && <Divider />}
                    <ListRow icon="time-outline" title={`${s.day} ${to12h(s.start_time)} – ${to12h(s.end_time)}`} subtitle={s.venue || undefined} />
                  </View>
                ))
              ) : (
                <Text style={styles.muted}>The lecturer hasn't added class times yet.</Text>
              )}
            </Panel>

            {can('school.manage') && departments.length > 0 && (
              <Panel title="Department" subtitle="Its head and dean see this course">
                <View style={styles.pick}>
                  {departments.map((d) => (
                    <Chip key={d.id} label={d.name} on={c.department_id === d.id} onPress={() => !busy && place(c.department_id === d.id ? null : d.id)} />
                  ))}
                </View>
              </Panel>
            )}
            {can('reviews.raise') && (
              <Panel>
                <ListRow
                  icon="eye-outline"
                  title="Ask for a review"
                  subtitle="The head of department gets it and answers"
                  onPress={() => router.push({ pathname: '/admin/reviews', params: { course: c.id } } as unknown as Href)}
                />
              </Panel>
            )}

            <ClassSignals courseCode={c.code} />
          </>
        )}
      </SchoolState>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  name: { fontFamily: ZuriFonts.labelSmBold, fontSize: 16, color: UI.ink, flex: 1 },
  muted: { fontFamily: ZuriFonts.bodyRegular, fontSize: 14, color: UI.muted, marginTop: 6 },
  pick: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
});
