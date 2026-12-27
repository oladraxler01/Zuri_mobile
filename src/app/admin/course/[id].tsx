import React, { useState } from 'react';
import { View, Text } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { askFirst } from '@/services/ask-first';
import { useInstitution } from '@/context/institution-context';
import { ScreenShell, Panel, Grid, StatTile, ListRow, Divider, StatusBadge } from '@/components/dashboard';
import { Chip } from '@/components/ui/chip';
import { EmptyState } from '@/components/states/state-view';
import { SchoolState } from '@/components/admin/school-state';
import { ClassSignals } from '@/components/lecturer/class-signals';
import { lecturerLabel, setCourseDepartment } from '@/services/school-api';
import { to12h } from '@/services/lecturer-api';
import { useSchoolWords } from '@/context/school-words-context';
import { capital, codeAndLevel, reword } from '@/utils/school-words';
import { makeStyles } from '@/theme';

/** One course taught at the school: who teaches it, class times, real class signals, hand-over. */
export default function AdminCourseScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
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
      askFirst('Could not reassign', reword(e?.message || 'Please try again.', words));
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
      askFirst('Couldn’t move the course', e?.message || 'Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const others = lecturers.filter((l) => l.user_id !== c?.lecturer_user_id);

  return (
    <ScreenShell back eyebrow={c ? (c.level ? codeAndLevel(c.code, `${c.level}L`, words) : c.code) : words.course.toUpperCase()} title={c?.title || capital(words.course)} edges={['top', 'bottom']}>
      <SchoolState>
        {!c ? (
          <EmptyState icon="library-outline" title={`${capital(words.course)} not found`} message={`It may have been removed by its ${words.teacher}.`} />
        ) : (
          <>
            <Grid min={150}>
              <StatTile label="Enrolled on Zuri" value={`${c.enrolled_count}`} icon="people-outline" />
              <StatTile label="Class size" value={`${c.cohort_size}`} icon="person-add-outline" />
              <StatTile label="Items published" value={`${c.published_items}`} icon="megaphone-outline" />
            </Grid>

            <Panel title={capital(words.teacher)} action={can('courses.manage') && others.length ? { label: picking ? 'Cancel' : 'Reassign', onPress: () => setPicking((p) => !p) } : undefined}>
              <View style={styles.row}>
                <Text style={styles.name}>{c.former_staff ? `No ${words.teacher}` : c.lecturer_name || `${capital(words.teacher)} (no name yet)`}</Text>
                {c.former_staff && <StatusBadge status="critical" label="Left Zuri" />}
              </View>
              {c.former_staff && <Text style={styles.muted}>The {words.teacher} deleted their account. Hand the {words.course} and its published work to another {words.teacher}.</Text>}
              {picking && (
                <View style={styles.pick}>
                  {others.map((l) => (
                    <Chip key={l.user_id} label={lecturerLabel(l, words)} on={false} onPress={() => !busy && handTo(l.user_id)} />
                  ))}
                </View>
              )}
              {!others.length && <Text style={styles.muted}>No other {words.teachers} at your school on Zuri yet.</Text>}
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
                <Text style={styles.muted}>The {words.teacher} hasn't added class times yet.</Text>
              )}
            </Panel>

            {can('school.manage') && departments.length > 0 && (
              <Panel title="Department" subtitle={words.kind === 'secondary' ? `Its head sees this ${words.course}` : 'Its head and dean see this course'}>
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

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3] },
  name: { ...t.type.headline, color: t.colors.text, flex: 1 },
  muted: { ...t.type.footnote, color: t.colors['text-subtle'], marginTop: t.space[2] },
  pick: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2], marginTop: t.space[3] },
}));
