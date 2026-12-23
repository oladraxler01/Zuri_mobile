import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { BentoScreen, ListTile, NumberTile, Pair, TileRow } from '@/components/bento';
import { BillView } from '@/components/records/bill-view';
import { ReportCards } from '@/components/records/report-cards';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { Button, Skeleton, StateView, Text } from '@/theme';
import { useLoaded } from '@/hooks/use-loaded';
import { getChild, unlinkGuardian } from '@/services/parent-api';
import { getChildFees, getChildResults } from '@/services/records-api';
import { dayLabel } from '@/utils/time';
import { childPlace } from './index';

const HOURS = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`);

/** What the child's school charges and has recorded as paid. */
function ChildFees({ id }: { id: string }) {
  const { data, error, loading, reload } = useLoaded(id, () => getChildFees(id));
  if (loading) return <Skeleton height={120} rounded="lg" />;
  if (error) return <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />;
  return data ? <BillView bill={data} /> : null;
}

/** One child, as their school and lecturers see it: courses, what's due, study days and notices. */
export default function ChildScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: c, error, loading, reload } = useLoaded(id ?? null, () => getChild(id));
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState('');

  const unlink = async () => {
    setAsking(false);
    try {
      await unlinkGuardian(id);
      router.replace('/parent' as Href);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t end the link. Try again.');
    }
  };

  return (
    <BentoScreen back backTo="/parent" eyebrow="Your child" title={c ? (c.name ?? 'Student') : 'Student'} subtitle={c ? childPlace(c) : undefined} edges={['top', 'bottom']} onRefresh={reload}>
      {loading && <Skeleton height={220} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {c && (
        <>
          <Pair>
            <NumberTile index={1} tone="tint" label="This week" value={`${c.week.days_studied}/7`} note={`days studied${c.week.minutes ? ` · ${HOURS(c.week.minutes)}` : ''}`} />
            <NumberTile index={2} label="Due soon" value={`${c.due.length}`} note="in the next 30 days" />
          </Pair>
          {c.school_records && (
            <>
              <Text variant="title-2" accessibilityRole="header">
                Report cards
              </Text>
              <ReportCards cacheKey={id} load={() => getChildResults(id)} />
              <Text variant="title-2" accessibilityRole="header">
                School fees
              </Text>
              <ChildFees id={id} />
            </>
          )}
          <ListTile index={3} title="Coming up">
            {c.due.length ? (
              c.due.map((d, i) => <TileRow key={i} icon="calendar-outline" title={d.title} meta={[d.course_code, d.kind, dayLabel(d.due_at)].filter(Boolean).join(' · ')} />)
            ) : (
              <Text variant="callout" color="text-muted">
                Nothing set by their {c.institution_kind === 'secondary' ? 'teachers' : 'lecturers'} for the next 30 days.
              </Text>
            )}
          </ListTile>
          <ListTile index={4} title={c.institution_kind === 'secondary' ? 'Subjects' : 'Courses'}>
            {c.courses.length ? (
              c.courses.map((x) => <TileRow key={x.code} icon="book-outline" title={`${x.code} · ${x.title}`} meta={x.teachers.join(', ') || undefined} />)
            ) : (
              <Text variant="callout" color="text-muted">
                None on Zuri yet.
              </Text>
            )}
          </ListTile>
          {c.notices.length > 0 && (
            <ListTile index={5} title="From the school">
              {c.notices.map((n) => (
                <React.Fragment key={n.id}>
                  <Text variant="subhead">{n.title}</Text>
                  <Text variant="callout" color="text-muted">
                    {n.body}
                  </Text>
                  {!!n.created_at && (
                    <Text variant="caption" color="text-subtle">
                      {dayLabel(n.created_at)}
                    </Text>
                  )}
                </React.Fragment>
              ))}
            </ListTile>
          )}
          <Text variant="footnote" color="text-subtle">
            {`You don’t see chats, notes, recordings or ${c.school_records ? 'practice scores' : 'scores'}.`}
          </Text>
          {!!problem && (
            <Text variant="footnote" color="danger" accessibilityLiveRegion="polite">
              {problem}
            </Text>
          )}
          <Button label="End this link" variant="text" onPress={() => setAsking(true)} />
        </>
      )}
      <ConfirmSheet
        visible={asking}
        title="End this link?"
        message={`You’ll stop seeing ${c?.name ?? 'this student'}. To link again you’ll need a new code.`}
        confirmLabel="End link"
        destructive
        onConfirm={unlink}
        onCancel={() => setAsking(false)}
      />
    </BentoScreen>
  );
}
