import React from 'react';
import { router, type Href } from 'expo-router';
import { BentoScreen, ListTile, TileRow } from '@/components/bento';
import { Skeleton, StateView } from '@/theme';
import { useSession } from '@/context/session-context';
import { useLoaded } from '@/hooks/use-loaded';
import { getMarkingClasses } from '@/services/records-api';

/** The classes a teacher enters results for (secondary schools). */
export default function MarkingClassesScreen() {
  const { user } = useSession();
  const { data, error, loading, reload } = useLoaded(user?.id ?? null, getMarkingClasses);
  return (
    <BentoScreen back backTo="/lecturer" eyebrow="Teaching" title="Results" edges={['top', 'bottom']} onRefresh={reload}>
      {loading && <Skeleton height={160} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {data?.length === 0 && <StateView kind="empty" icon="ribbon-outline" title="No classes yet" body="When the school puts your subject in a class, you enter its results here." />}
      {!!data?.length && (
        <ListTile title="Your classes">
          {data.map((c) => (
            <TileRow
              key={c.id}
              icon="people-outline"
              title={c.name}
              meta={[c.session, c.class_teacher ? 'You’re the class teacher' : null, c.subjects.join(', ')].filter(Boolean).join(' · ')}
              onPress={() => router.push({ pathname: '/teach/results/[id]', params: { id: c.id, name: c.name } } as unknown as Href)}
            />
          ))}
        </ListTile>
      )}
    </BentoScreen>
  );
}
