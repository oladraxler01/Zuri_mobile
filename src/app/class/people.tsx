import React, { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, Row, Rows } from '@/components/layers';
import { askFirst } from '@/services/ask-first';
import { classMembers, setClassRole, type ClassMember } from '@/services/class-pack-api';
import { personLabel } from '@/services/people-api';
import { Button, Skeleton, Text } from '@/theme';

/** Who's in the bubble, and who else can add things. Reps only. */
export default function ClassPeopleScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const [people, setPeople] = useState<ClassMember[] | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      setPeople(await classMembers(id));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This didn’t load.');
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  const change = (p: ClassMember) => {
    const role = p.role === 'rep' ? 'student' : 'rep';
    const set = () => setClassRole(id, p.user_id, role).then(load).catch((e) => askFirst('That didn’t work', e instanceof Error ? e.message : 'Please try again.'));
    askFirst(role === 'rep' ? `Let ${personLabel(p)} add things?` : `Stop ${personLabel(p)} adding things?`, role === 'rep' ? 'They can add and remove courses and files for everyone.' : 'They stay in the bubble.', [
      { text: 'Cancel', style: 'cancel' },
      { text: role === 'rep' ? 'Let them' : 'Stop', onPress: set },
    ]);
  };

  return (
    <Layer leave="back" leaveTo="/class" title="People" onRefresh={load} footer={error ? <Button label="Try again" onPress={load} block /> : undefined}>
      {!!error && <Text color="text-muted">{error}</Text>}
      {!people && !error && <Skeleton height={60} />}
      <Rows>
        {people?.map((p) => (
          <Row key={p.user_id} icon={p.role === 'rep' ? 'star-outline' : 'person-outline'} title={p.me ? 'You' : personLabel(p)} hint={p.role === 'rep' ? 'Can add things' : undefined} onPress={p.me ? undefined : () => change(p)} />
        ))}
      </Rows>
      {people?.length === 1 && <Text color="text-muted">People appear here when they use your link.</Text>}
    </Layer>
  );
}
