import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { BentoScreen, ListTile, TileRow } from '@/components/bento';
import { GuardianCodeTile } from '@/components/guardian-code';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { Button, Skeleton, StateView, Text } from '@/theme';
import { useInstitution } from '@/context/institution-context';
import { useLoaded } from '@/hooks/use-loaded';
import { getStudentGuardians, makeGuardianCode, unlinkGuardian, type Guardian } from '@/services/parent-api';

/** A secondary school links its students' parents: who is linked, a code for a new one, and ending it. */
export default function StudentParentsScreen() {
  const { student, name } = useLocalSearchParams<{ student: string; name?: string }>();
  const { institutionId } = useInstitution();
  const { data, error, loading, reload, setData } = useLoaded(institutionId ? `${institutionId}:${student}` : null, () => getStudentGuardians(student, institutionId!));
  const [ending, setEnding] = useState<Guardian | null>(null);
  const [problem, setProblem] = useState('');

  const end = async () => {
    const g = ending!;
    setEnding(null);
    setProblem('');
    try {
      await unlinkGuardian(g.id);
      setData((data ?? []).filter((x) => x.id !== g.id));
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t end the link. Try again.');
    }
  };

  return (
    <BentoScreen back backTo="/admin/students" eyebrow={name || 'Student'} title="Parents" subtitle="Check who someone is before you give them a code." edges={['top', 'bottom']}>
      {loading && <Skeleton height={120} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {data && (
        <ListTile title="Linked">
          {data.length ? (
            data.map((g) => (
              <TileRow
                key={g.id}
                icon="person-outline"
                title={g.name ?? g.email ?? 'Someone'}
                meta={[g.relation, g.name ? g.email : null].filter(Boolean).join(' · ')}
                trailing={<Button size="sm" variant="text" label="Remove" accessibilityLabel={`Remove ${g.name ?? 'this person'}`} onPress={() => setEnding(g)} />}
              />
            ))
          ) : (
            <Text variant="callout" color="text-muted">
              No parent linked yet.
            </Text>
          )}
          {!!problem && (
            <Text variant="footnote" color="danger">
              {problem}
            </Text>
          )}
        </ListTile>
      )}
      {institutionId && data && <GuardianCodeTile index={2} make={() => makeGuardianCode({ userId: student, institutionId })} who="this student’s parent or guardian" />}
      <ConfirmSheet visible={!!ending} title={`Remove ${ending?.name ?? 'this person'}?`} message="They’ll stop seeing this student straight away." confirmLabel="Remove" destructive onConfirm={end} onCancel={() => setEnding(null)} />
    </BentoScreen>
  );
}
