import React, { useCallback, useEffect, useState } from 'react';
import { Layer, Row, Rows } from '@/components/layers';
import { askFirst } from '@/services/ask-first';
import { classesToReview, decideClass, type ReviewPack } from '@/services/class-pack-api';
import { personLabel } from '@/services/people-api';
import { BottomSheet, Button, Skeleton, Text } from '@/theme';

const WORDS = { pending: 'Waiting', approved: 'Approved', declined: 'Declined' } as const;

/** Zuri's own people only (the server checks): every class, those waiting first. */
export default function ClassReviewScreen() {
  const [packs, setPacks] = useState<ReviewPack[] | null>(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<ReviewPack | null>(null);
  const load = useCallback(async () => {
    try {
      setPacks(await classesToReview());
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'This didn’t load.');
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);
  const decide = (approve: boolean) => {
    const p = open!;
    setOpen(null);
    decideClass(p.id, approve).then(load).catch((e) => askFirst('That didn’t work', e instanceof Error ? e.message : 'Please try again.'));
  };

  return (
    <>
      <Layer leave="back" leaveTo="/class" title="All classes" onRefresh={load} footer={error ? <Button label="Try again" onPress={load} block /> : undefined}>
        {!!error && <Text color="text-muted">{error}</Text>}
        {!packs && !error && <Skeleton height={60} />}
        {packs?.length === 0 && <Text color="text-muted">No classes yet.</Text>}
        <Rows>
          {packs?.map((p) => (
            <Row
              key={p.id}
              icon={p.status === 'pending' ? 'time-outline' : p.status === 'approved' ? 'checkmark-circle-outline' : 'close-circle-outline'}
              title={`${p.name}, ${p.school}`}
              hint={p.status === 'approved' ? `${p.members} in, ${p.active} active this week` : WORDS[p.status]}
              onPress={() => setOpen(p)}
            />
          ))}
        </Rows>
      </Layer>
      <BottomSheet
        visible={!!open}
        onDismiss={() => setOpen(null)}
        title={open?.name ?? ''}
        primary={open?.status === 'approved' ? undefined : { label: 'Approve', onPress: () => decide(true) }}
        secondary={open?.status === 'declined' ? undefined : { label: open?.status === 'approved' ? 'Close this class' : 'Decline', variant: 'text', onPress: () => decide(false) }}
      >
        <Text>{open?.school}</Text>
        <Text color="text-muted">{`Course reps: ${open?.reps.map((r) => personLabel(r)).join(', ') || 'none'}`}</Text>
        <Text color="text-muted">{`${open?.courses} courses, ${open?.files} notes, ${open?.members} classmates`}</Text>
      </BottomSheet>
    </>
  );
}
