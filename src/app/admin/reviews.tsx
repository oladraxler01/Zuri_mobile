import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { BentoScreen, ListTile, Tile } from '@/components/bento';
import { Button, Chip, Skeleton, StateView, Text, TextField, makeStyles } from '@/theme';
import { useInstitution } from '@/context/institution-context';
import { useLoaded } from '@/hooks/use-loaded';
import { answerReview, closeReview, getReviews, raiseReview, type SchoolReviewDTO } from '@/services/school-api';
import { dayLabel } from '@/utils/time';

const STATUS = {
  open: { label: 'Needs an answer', status: 'warning' },
  answered: { label: 'Answered', status: 'success' },
  closed: { label: 'Closed', status: undefined },
} as const;

/** Reviews: ask a department about a course or how it's doing, answer, and close. */
export default function ReviewsScreen() {
  const params = useLocalSearchParams<{ course?: string }>();
  const { institutionId, can } = useInstitution();
  const { data, error, loading, reload, setData } = useLoaded(institutionId, () => getReviews(institutionId!));
  const [showClosed, setShowClosed] = useState(false);
  const [asking, setAsking] = useState(!!params.course);

  const put = (r: SchoolReviewDTO) => setData((data ?? []).map((x) => (x.id === r.id ? r : x)));
  const shown = (data ?? []).filter((r) => showClosed || r.status !== 'closed');
  const closed = (data ?? []).length - (data ?? []).filter((r) => r.status !== 'closed').length;

  return (
    <BentoScreen back backTo="/institution" eyebrow="Quality" title="Reviews" subtitle="Ask a department about something you noticed, and keep the answer." edges={['top', 'bottom']} onRefresh={reload}>
      {can('reviews.raise') && !asking && <Button block icon="add-outline" label="Ask for a review" onPress={() => setAsking(true)} />}
      {asking && institutionId && (
        <NewReview
          institutionId={institutionId}
          course={params.course}
          onCancel={() => setAsking(false)}
          onDone={(r) => {
            setAsking(false);
            setData([r, ...(data ?? [])]);
          }}
        />
      )}
      {loading && <Skeleton height={160} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {data && !shown.length && <StateView kind="empty" icon="checkmark-done-outline" title="Nothing waiting" body="Reviews you ask for or need to answer show here." />}
      {shown.map((r, i) => (
        <ReviewTile key={r.id} index={i + 2} review={r} onChange={put} />
      ))}
      {closed > 0 && <Button variant="text" label={showClosed ? 'Hide closed' : `Show ${closed} closed`} onPress={() => setShowClosed((s) => !s)} />}
    </BentoScreen>
  );
}

function ReviewTile({ index, review: r, onChange }: { index: number; review: SchoolReviewDTO; onChange: (r: SchoolReviewDTO) => void }) {
  const styles = useStyles();
  const [answering, setAnswering] = useState(false);
  const [answer, setAnswer] = useState(r.answer ?? '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const run = async (work: () => Promise<SchoolReviewDTO>) => {
    setBusy(true);
    setProblem('');
    try {
      onChange(await work());
      setAnswering(false);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const s = STATUS[r.status];
  return (
    <Tile index={index}>
      <Chip label={s.label} status={s.status} />
      <Text variant="headline">{r.title}</Text>
      <Text variant="caption" color="text-subtle">
        {[r.course ? r.course.code : null, r.department?.name ?? 'Whole school', r.raised_by, r.created_at ? dayLabel(r.created_at) : null].filter(Boolean).join(' · ')}
      </Text>
      {!!r.detail && (
        <Text variant="callout" color="text-muted">
          {r.detail}
        </Text>
      )}
      {!!r.answer && !answering && (
        <View style={styles.answer}>
          <Text variant="caption" color="text-subtle">
            {r.answered_by ? `${r.answered_by} answered` : 'Answer'}
          </Text>
          <Text variant="callout">{r.answer}</Text>
        </View>
      )}
      {answering && <TextField label="Your answer" value={answer} onChangeText={setAnswer} multiline maxLength={5000} autoFocus />}
      {!!problem && (
        <Text variant="footnote" color="danger">
          {problem}
        </Text>
      )}
      <View style={styles.actions}>
        {answering ? (
          <>
            <Button size="sm" label="Send answer" loading={busy} disabled={!answer.trim()} onPress={() => run(() => answerReview(r.id, answer.trim()))} />
            <Button size="sm" variant="text" label="Cancel" onPress={() => setAnswering(false)} />
          </>
        ) : (
          <>
            {r.can_answer && <Button size="sm" variant={r.answer ? 'secondary' : 'primary'} label={r.answer ? 'Change answer' : 'Answer'} onPress={() => setAnswering(true)} />}
            {r.can_close && <Button size="sm" variant="tonal" label="Close review" loading={busy} onPress={() => run(() => closeReview(r.id))} />}
          </>
        )}
      </View>
    </Tile>
  );
}

function NewReview({ institutionId, course, onCancel, onDone }: { institutionId: string; course?: string; onCancel: () => void; onDone: (r: SchoolReviewDTO) => void }) {
  const styles = useStyles();
  const { hierarchy, courses, overview } = useInstitution();
  const picked = courses.find((c) => c.id === course);
  // Only the departments this person's role covers.
  const mine = new Set((overview?.departments ?? []).map((d) => d.id));
  const departments = (hierarchy?.faculties ?? []).flatMap((f) => f.departments).filter((d) => mine.has(d.id));
  const [department, setDepartment] = useState(departments.length === 1 ? departments[0].id : '');
  const [title, setTitle] = useState('');
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const send = async () => {
    setBusy(true);
    setProblem('');
    try {
      onDone(
        await raiseReview(institutionId, {
          title: title.trim(),
          ...(detail.trim() ? { detail: detail.trim() } : {}),
          ...(picked ? { lecturer_course_id: picked.id } : department ? { department_id: department } : {}),
        })
      );
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t send. Try again.');
      setBusy(false);
    }
  };

  return (
    <ListTile title="New review" action={{ label: 'Cancel', onPress: onCancel }}>
      {picked ? (
        <Text variant="subhead">
          {picked.code} · {picked.title}
        </Text>
      ) : (
        <>
          <Text variant="subhead">Which department?</Text>
          <View style={styles.actions}>
            {overview?.whole_school && <Chip role="radio" label="Whole school" selected={!department} onPress={() => setDepartment('')} />}
            {departments.map((d) => (
              <Chip key={d.id} role="radio" label={d.name} selected={department === d.id} onPress={() => setDepartment(d.id)} />
            ))}
          </View>
        </>
      )}
      <TextField label="What should they look at?" value={title} onChangeText={setTitle} maxLength={200} placeholder="No quiz since May" />
      <TextField label="More detail (optional)" value={detail} onChangeText={setDetail} maxLength={5000} multiline />
      {!!problem && (
        <Text variant="footnote" color="danger">
          {problem}
        </Text>
      )}
      <Button block label="Ask for review" loading={busy} disabled={!title.trim() || (!picked && !department && !overview?.whole_school)} onPress={send} />
    </ListTile>
  );
}

const useStyles = makeStyles((t) => ({
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  answer: { backgroundColor: t.colors['surface-sunken'], borderRadius: t.radius.md, padding: t.space[3], gap: t.space[1] },
}));
