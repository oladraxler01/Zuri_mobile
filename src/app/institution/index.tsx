import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { ZuriFonts } from '@/constants/zuri-theme';
import { UI } from '@/constants/zuri-ui';
import { useInstitution } from '@/context/institution-context';
import { ScreenShell, Panel, Grid, StatTile, ListRow, Divider, StatusBadge } from '@/components/dashboard';
import { EmptyState } from '@/components/states/state-view';
import { SchoolState } from '@/components/admin/school-state';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';

/** Institution dashboard: the university at a glance, from the server. */
export default function InstitutionOverviewScreen() {
  const words = useSchoolWords();
  const { hierarchy, courses, lecturers, requests } = useInstitution();
  const faculties = hierarchy?.faculties ?? [];
  const departments = faculties.flatMap((f) => f.departments);
  const enrolled = courses.reduce((n, c) => n + (c.enrolled_count || 0), 0);
  const unowned = courses.filter((c) => c.former_staff);
  const pending = lecturers.filter((l) => l.verification === 'pending');

  return (
    <ScreenShell eyebrow={(hierarchy?.code || words.schoolArea).toUpperCase()} title={hierarchy?.name || `${capital(words.institution)} overview`}>
      <SchoolState>
        <Grid min={160}>
          <StatTile label={capital(words.teachers)} value={`${lecturers.length}`} icon="person-outline" />
          <StatTile label={`${capital(words.courses)} taught`} value={`${courses.length}`} icon="library-outline" />
          <StatTile label="Enrolments" value={enrolled.toLocaleString()} icon="people-outline" />
          <StatTile label="Departments" value={`${departments.length}`} icon="business-outline" />
        </Grid>

        {(unowned.length > 0 || pending.length > 0 || requests.length > 0) && (
          <Panel title="Needs attention">
            {requests.length > 0 && (
              <ListRow
                icon="person-add-outline"
                title={`${requests.length} ${requests.length === 1 ? 'person wants' : 'people want'} to teach here`}
                right={<StatusBadge status="warning" label="Review" />}
                onPress={() => router.push('/admin/lecturers' as Href)}
              />
            )}
            {requests.length > 0 && (pending.length > 0 || unowned.length > 0) && <Divider />}
            {pending.length > 0 && (
              <ListRow
                icon="id-card-outline"
                title={`${pending.length} ${pending.length === 1 ? `${words.teacher} is` : `${words.teachers} are`} waiting for staff ID verification`}
                right={<StatusBadge status="warning" label="Pending" />}
                onPress={() => router.push('/admin/lecturers' as Href)}
              />
            )}
            {pending.length > 0 && unowned.length > 0 && <Divider />}
            {unowned.length > 0 && (
              <ListRow
                icon="swap-horizontal-outline"
                title={`${unowned.length} ${unowned.length === 1 ? `${words.course} has` : `${words.courses} have`} no ${words.teacher}`}
                subtitle={`Their ${words.teacher} left Zuri. Hand them to someone else.`}
                right={<StatusBadge status="critical" label="Reassign" />}
                onPress={() => router.push(`/admin/course/${unowned[0].id}` as Href)}
              />
            )}
          </Panel>
        )}

        <Panel title={capital(words.faculties)} subtitle={faculties.length ? `Tap to see departments and ${words.programmes}` : undefined}>
          {faculties.length ? (
            faculties.map((f, i) => (
              <View key={f.id}>
                {i > 0 && <Divider />}
                <ListRow
                  icon="business-outline"
                  title={f.name}
                  subtitle={`${f.departments.length} ${f.departments.length === 1 ? 'department' : 'departments'}`}
                  onPress={() => router.push(`/admin/faculty/${f.id}` as Href)}
                />
              </View>
            ))
          ) : (
            <EmptyState compact icon="business-outline" title={`No ${words.faculties} yet`} message={`Your school's ${words.faculties} and departments appear here once they're on Zuri.`} />
          )}
        </Panel>

        <Panel title={`${capital(words.school)}-wide intelligence`} action={{ label: 'Open', onPress: () => router.push('/admin/intelligence' as Href) }}>
          <Text style={styles.body}>AI usage and cost, your {words.school}'s research, and a search across {words.lectures} and materials.</Text>
        </Panel>
      </SchoolState>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  body: { fontFamily: ZuriFonts.bodyRegular, fontSize: 15, lineHeight: 22, color: UI.inkSoft },
});
