import React from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { useInstitution } from '@/context/institution-context';
import { ScreenShell, Panel, Grid, StatTile, ListRow, Divider } from '@/components/dashboard';
import { EmptyState } from '@/components/states/state-view';
import { SchoolState } from '@/components/admin/school-state';

/**
 * Students at the school. Zuri's server has no student directory for school
 * admins yet, so this shows real enrolment counts per course and says plainly
 * that the named list isn't available.
 */
export default function StudentOverviewScreen() {
  const { courses } = useInstitution();
  const enrolled = courses.reduce((n, c) => n + (c.enrolled_count || 0), 0);
  const ranked = [...courses].filter((c) => c.enrolled_count > 0).sort((a, b) => b.enrolled_count - a.enrolled_count);

  return (
    <ScreenShell back eyebrow="STUDENTS" title="Student overview" edges={['top', 'bottom']}>
      <SchoolState>
        <Grid min={150}>
          <StatTile label="Course enrolments" value={enrolled.toLocaleString()} icon="people-outline" />
          <StatTile label="Courses with students" value={`${ranked.length}`} icon="library-outline" />
        </Grid>

        <EmptyState
          compact
          icon="people-outline"
          title="Student directory not available yet"
          message="Zuri can't list individual students for school admins yet. Enrolment counts per course are below."
        />

        {ranked.length > 0 && (
          <Panel title="Enrolment by course">
            {ranked.map((c, i) => (
              <View key={c.id}>
                {i > 0 && <Divider />}
                <ListRow title={`${c.code} · ${c.title}`} subtitle={`${c.enrolled_count} enrolled`} onPress={() => router.push(`/admin/course/${c.id}` as Href)} />
              </View>
            ))}
          </Panel>
        )}
      </SchoolState>
    </ScreenShell>
  );
}
