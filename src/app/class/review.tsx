import React, { useCallback, useEffect, useState } from 'react';
import { Layer, Row, Rows } from '@/components/layers';
import { askFirst } from '@/services/ask-first';
import { classesToReview, decideClass, type ReviewPack } from '@/services/class-pack-api';
import { personLabel } from '@/services/people-api';
import { BottomSheet, Button, Skeleton, Text } from '@/theme';

const WORDS = { approved: 'Open', paused: 'Paused: waiting for you', declined: 'Closed' } as const;
const hint = (p: ReviewPack) => [WORDS[p.status], p.reports.length && `${p.reports.length} ${p.reports.length === 1 ? 'report' : 'reports'}`, `${p.members} in`].filter(Boolean).join(' · ');

/** Zuri's own people only (the server checks): every bubble, reported ones first. */
export default function BubbleReviewScreen() {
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
  const reported = !!open?.reports.length;

  return (
    <>
      <Layer leave="back" leaveTo="/class" title="Reported bubbles" onRefresh={load} footer={error ? <Button label="Try again" onPress={load} block /> : undefined}>
        {!!error && <Text color="text-muted">{error}</Text>}
        {!packs && !error && <Skeleton height={60} />}
        {packs && !packs.some((p) => p.reports.length) && <Text color="text-muted">Nothing is reported. Every bubble is listed here.</Text>}
        <Rows>
          {packs?.map((p) => (
            <Row
              key={p.id}
              icon={p.reports.length ? 'flag-outline' : p.status === 'declined' ? 'close-circle-outline' : 'people-circle-outline'}
              title={[p.name, p.school].filter(Boolean).join(', ')}
              hint={hint(p)}
              hintTone={p.reports.length ? 'danger' : 'text-muted'}
              onPress={() => setOpen(p)}
            />
          ))}
        </Rows>
      </Layer>
      <BottomSheet
        visible={!!open}
        onDismiss={() => setOpen(null)}
        title={open?.name ?? ''}
        primary={open?.status !== 'approved' || reported ? { label: open?.status === 'approved' ? 'It’s fine' : 'Open it again', onPress: () => decide(true) } : undefined}
        secondary={open?.status === 'declined' ? undefined : { label: 'Close this bubble', variant: 'text', onPress: () => decide(false) }}
      >
        <Text color="text-muted">{`Looked after by ${open?.reps.map((r) => personLabel(r)).join(', ') || 'nobody'}`}</Text>
        <Text color="text-muted">{`${open?.courses} courses, ${open?.files} files, ${open?.members} people`}</Text>
        {open?.reports.map((r, i) => (
          <Text key={i}>{r.file ? `File “${r.file}”: ${r.reason}` : r.reason}</Text>
        ))}
      </BottomSheet>
    </>
  );
}
