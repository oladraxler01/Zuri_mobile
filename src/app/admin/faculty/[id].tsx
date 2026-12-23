import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useInstitution } from '@/context/institution-context';
import { ScreenShell, Panel, Grid, StatTile, ListRow, Divider } from '@/components/dashboard';
import { EmptyState } from '@/components/states/state-view';
import { SchoolState } from '@/components/admin/school-state';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';

/** One faculty from the school's structure on the server: departments and programmes. */
export default function FacultyScreen() {
  const words = useSchoolWords();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { hierarchy } = useInstitution();
  const f = hierarchy?.faculties.find((x) => x.id === id);
  const programmes = f?.departments.flatMap((d) => d.programs ?? []) ?? [];

  return (
    <ScreenShell back eyebrow={f?.code?.toUpperCase() || words.faculty.toUpperCase()} title={f?.name || capital(words.faculty)} edges={['top', 'bottom']}>
      <SchoolState>
        {!f ? (
          <EmptyState icon="business-outline" title={`${capital(words.faculty)} not found`} message="It may have been removed from your school's structure." />
        ) : (
          <>
            <Grid min={150}>
              <StatTile label="Departments" value={`${f.departments.length}`} icon="git-branch-outline" />
              <StatTile label={capital(words.programmes)} value={`${programmes.length}`} icon="school-outline" />
            </Grid>
            {f.departments.length ? (
              f.departments.map((d) => (
                <Panel key={d.id} title={d.name} subtitle={d.code || undefined}>
                  {(d.programs ?? []).length ? (
                    d.programs.map((p, i) => (
                      <View key={p.id}>
                        {i > 0 && <Divider />}
                        <ListRow
                          icon="school-outline"
                          title={p.name}
                          subtitle={[p.degree_type, p.duration_years ? `${p.duration_years} years` : null].filter(Boolean).join(' · ') || undefined}
                        />
                      </View>
                    ))
                  ) : (
                    <EmptyState compact icon="school-outline" title={`No ${words.programmes} listed`} />
                  )}
                </Panel>
              ))
            ) : (
              <EmptyState compact icon="git-branch-outline" title="No departments yet" />
            )}
          </>
        )}
      </SchoolState>
    </ScreenShell>
  );
}
