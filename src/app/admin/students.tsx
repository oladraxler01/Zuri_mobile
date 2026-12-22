import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, ActivityIndicator, StyleSheet } from 'react-native';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ZuriFonts } from '@/constants/zuri-theme';
import { UI } from '@/constants/zuri-ui';
import { useInstitution } from '@/context/institution-context';
import { ScreenShell, Panel, Grid, StatTile, ListRow, Divider } from '@/components/dashboard';
import { EmptyState, ErrorState } from '@/components/states/state-view';
import { SchoolState } from '@/components/admin/school-state';
import { getSchoolStudents, type SchoolStudentDTO } from '@/services/school-api';

/** The students at the school on Zuri (GET /academic/school/students). */
export default function StudentOverviewScreen() {
  return (
    <ScreenShell back eyebrow="STUDENTS" title="Student overview" edges={['top', 'bottom']}>
      <SchoolState>
        <Directory />
      </SchoolState>
    </ScreenShell>
  );
}

function Directory() {
  const { institutionId, courses, can, overview } = useInstitution();
  // In a secondary school the office links parents; a university student does it themselves.
  const linksParents = can('school.manage') && overview?.institution_kind === 'secondary';
  const [students, setStudents] = useState<SchoolStudentDTO[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');

  const load = useCallback(() => {
    if (!institutionId) return;
    setError('');
    setStudents(null);
    getSchoolStudents(institutionId)
      .then(setStudents)
      .catch((e) => setError(e?.message || 'Could not load students.'));
  }, [institutionId]);
  useEffect(load, [load]);

  if (error) return <ErrorState message={error} onRetry={load} />;
  if (!students) return <ActivityIndicator color={UI.ink} style={{ marginVertical: 30 }} />;

  const enrolments = courses.reduce((n, c) => n + (c.enrolled_count || 0), 0);
  const q = query.trim().toLowerCase();
  const list = students.filter((s) => !q || `${s.name ?? ''} ${s.email ?? ''} ${s.matric_number ?? ''}`.toLowerCase().includes(q));

  return (
    <>
      <Grid min={150}>
        <StatTile label="Students on Zuri" value={students.length.toLocaleString()} icon="people-outline" />
        <StatTile label="Course enrolments" value={enrolments.toLocaleString()} icon="library-outline" />
      </Grid>
      {students.length ? (
        <Panel title="Directory" subtitle={linksParents ? 'Tap a student to link their parents' : 'Students who joined your school on Zuri'}>
          <View style={styles.search}>
            <Ionicons name="search" size={16} color={UI.muted} />
            <TextInput style={styles.searchInput} value={query} onChangeText={setQuery} placeholder="Name, email or matric number" placeholderTextColor={UI.muted} />
          </View>
          {list.length ? (
            list.map((s, i) => (
              <View key={s.user_id}>
                {i > 0 && <Divider />}
                <ListRow
                  icon="person-outline"
                  title={s.name || s.email || 'Student (no name yet)'}
                  subtitle={[s.matric_number, `${s.courses} ${s.courses === 1 ? 'course' : 'courses'}`, s.name ? s.email : null].filter(Boolean).join(' · ')}
                  onPress={
                    linksParents
                      ? () => router.push({ pathname: '/admin/parents/[student]', params: { student: s.user_id, name: s.name ?? '' } } as unknown as Href)
                      : undefined
                  }
                />
              </View>
            ))
          ) : (
            <Text style={styles.muted}>No student matches “{query.trim()}”.</Text>
          )}
        </Panel>
      ) : (
        <EmptyState compact icon="people-outline" title="No students yet" message="Students appear here once they join your school on Zuri." />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  muted: { fontFamily: ZuriFonts.bodyRegular, fontSize: 14, color: UI.muted },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: UI.border, borderRadius: 12, paddingHorizontal: 12, height: 44, marginBottom: 8 },
  searchInput: { flex: 1, fontFamily: ZuriFonts.bodyRegular, fontSize: 14, color: UI.ink },
});
