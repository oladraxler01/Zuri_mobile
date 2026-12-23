import React from 'react';
import { router, type Href } from 'expo-router';
import { BentoScreen, ListTile, TileRow } from '@/components/bento';
import { Skeleton, StateView, Text } from '@/theme';
import { useInstitution } from '@/context/institution-context';
import { useLoaded } from '@/hooks/use-loaded';
import { getSchoolClasses, sessionNow } from '@/services/records-api';

/** A secondary school's classes this year, and their results. */
export default function SchoolClassesScreen() {
  const { institutionId, can } = useInstitution();
  const session = sessionNow();
  const { data, error, loading, reload } = useLoaded(institutionId ? `${institutionId}:${session}` : null, () => getSchoolClasses(institutionId!, session));
  return (
    <BentoScreen back backTo="/institution" eyebrow={session} title="Classes" edges={['top', 'bottom']} onRefresh={reload}>
      {loading && <Skeleton height={200} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {data?.length === 0 && <StateView kind="empty" icon="people-outline" title="No classes yet" body="The administrator adds them on the website, or uploads the whole school’s list there." />}
      {!!data?.length && (
        <ListTile>
          {data.map((c) => (
            <TileRow
              key={c.id}
              icon="people-outline"
              title={c.name}
              meta={[c.class_teacher?.name ?? 'No class teacher', `${c.student_count} students`, `${c.subject_count} subjects`].join(' · ')}
              onPress={can('results.view') ? () => router.push({ pathname: '/admin/class/[id]', params: { id: c.id, name: c.name } } as unknown as Href) : undefined}
            />
          ))}
        </ListTile>
      )}
      {can('school.manage') && (
        <Text variant="footnote" color="text-muted">
          To add classes, subjects or everyone at once from a spreadsheet, open School on the Zuri website.
        </Text>
      )}
    </BentoScreen>
  );
}
