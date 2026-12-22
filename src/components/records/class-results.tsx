import React, { useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { ListTile, Tile } from '@/components/bento';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { Button, Chip, makeStyles, Skeleton, StateView, Text, TextField } from '@/theme';
import { useLoaded } from '@/hooks/use-loaded';
import {
  getSheet,
  gradeOf,
  publishResults,
  readScore,
  saveNote,
  saveScores,
  termName,
  termNow,
  TERMS,
  totalOf,
  unpublishResults,
  type ResultSheet,
  type Scores,
} from '@/services/records-api';
import { dayLabel } from '@/utils/time';

type Student = ResultSheet['students'][number];
const nameOf = (s: Student) => s.name ?? s.admission_number ?? 'No name yet';

/**
 * One class's results for a term: scores by subject, a comment on each student,
 * and publishing. What the person may do comes with the sheet, and the server
 * checks again on every save.
 */
export function ClassResults({ classId }: { classId: string }) {
  const styles = useStyles();
  const [term, setTerm] = useState(termNow());
  const { data, error, loading, reload } = useLoaded(`${classId}:${term}`, () => getSheet(classId, term));
  return (
    <>
      <View style={styles.chips}>
        {TERMS.map((t) => (
          <Chip key={t} role="radio" label={termName(t)} selected={term === t} onPress={() => setTerm(t)} />
        ))}
      </View>
      {loading && <Skeleton height={260} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {data && <Sheet key={`${classId}:${term}`} sheet={data} reload={reload} />}
    </>
  );
}

function Sheet({ sheet, reload }: { sheet: ResultSheet; reload: () => Promise<void> }) {
  const styles = useStyles();
  const [course, setCourse] = useState((sheet.subjects.find((s) => s.can_edit) ?? sheet.subjects[0])?.lecturer_course_id);
  const subject = sheet.subjects.find((s) => s.lecturer_course_id === course);
  if (!subject) return <StateView kind="empty" icon="book-outline" title="No subjects yet" body="The school adds the subjects this class takes. Then their teachers can enter scores." />;
  if (!sheet.students.length) return <StateView kind="empty" icon="people-outline" title="No students yet" body="The school puts students in this class first." />;
  return (
    <>
      <Publishing sheet={sheet} reload={reload} />
      {sheet.subjects.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.subjects}>
          {sheet.subjects.map((s) => (
            <Chip key={s.lecturer_course_id} role="radio" label={s.title} selected={s.lecturer_course_id === course} onPress={() => setCourse(s.lecturer_course_id)} />
          ))}
        </ScrollView>
      )}
      <Marks key={subject.lecturer_course_id} sheet={sheet} subject={subject} reload={reload} />
      {(sheet.can.teacher_note || sheet.can.head_note) && <Comments sheet={sheet} reload={reload} />}
    </>
  );
}

function Marks({ sheet, subject, reload }: { sheet: ResultSheet; subject: ResultSheet['subjects'][number]; reload: () => Promise<void> }) {
  const styles = useStyles();
  const [typed, setTyped] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const course = subject.lecturer_course_id;
  const saved = (s: Student): Scores => s.scores[course] ?? sheet.components.map(() => null);
  const text = (s: Student, i: number) => typed[s.user_id]?.[i] ?? saved(s)[i]?.toString() ?? '';
  const read = (s: Student) => sheet.components.map((c, i) => readScore(text(s, i), c.max));
  const changed = sheet.students.filter((s) => typed[s.user_id] && read(s).some((v, i) => v !== saved(s)[i]));

  const save = async () => {
    const bad = changed.find((s) => read(s).includes('bad'));
    if (bad) return setProblem(`Check the scores for ${nameOf(bad)}.`);
    setBusy(true);
    setProblem('');
    try {
      await saveScores(sheet.class.id, sheet.term, course, Object.fromEntries(changed.map((s) => [s.user_id, read(s) as Scores])));
      await reload();
      setTyped({});
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <ListTile index={2} title={subject.title} note={subject.can_edit ? 'Leave a box empty if the score isn’t in yet.' : undefined}>
      {sheet.students.map((s) => {
        const values = read(s);
        const total = values.includes('bad') ? null : totalOf(values as Scores);
        const grade = gradeOf(sheet.grades, total);
        return (
          <View key={s.user_id} style={styles.student}>
            <View style={styles.name}>
              <Text variant="subhead" style={{ flex: 1 }}>
                {nameOf(s)}
              </Text>
              <Text variant="headline">{total === null ? '–' : `${total}${grade ? ` · ${grade.grade}` : ''}`}</Text>
            </View>
            <View style={styles.boxes}>
              {sheet.components.map((c, i) => (
                <View key={c.name} style={{ flex: 1 }}>
                  <Text variant="caption" color="text-subtle">{`${c.name} /${c.max}`}</Text>
                  {subject.can_edit ? (
                    <TextInput
                      accessibilityLabel={`${c.name} for ${nameOf(s)}`}
                      keyboardType="decimal-pad"
                      maxLength={5}
                      value={text(s, i)}
                      onChangeText={(v) => setTyped({ ...typed, [s.user_id]: sheet.components.map((_, j) => (j === i ? v : text(s, j))) })}
                      style={[styles.box, values[i] === 'bad' && styles.bad]}
                    />
                  ) : (
                    <Text variant="body">{saved(s)[i] ?? '–'}</Text>
                  )}
                </View>
              ))}
            </View>
          </View>
        );
      })}
      {!!problem && (
        <Text variant="footnote" color="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      {subject.can_edit && (
        <Button block label={changed.length ? `Save ${changed.length} ${changed.length === 1 ? 'student' : 'students'}` : 'Saved'} loading={busy} disabled={!changed.length} onPress={save} />
      )}
    </ListTile>
  );
}

function Comments({ sheet, reload }: { sheet: ResultSheet; reload: () => Promise<void> }) {
  const [open, setOpen] = useState<Student | null>(null);
  const [words, setWords] = useState({ teacher: '', head: '' });
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const save = async () => {
    setBusy(true);
    setProblem('');
    try {
      await saveNote(sheet.class.id, sheet.term, open!.user_id, { ...(sheet.can.teacher_note ? { teacher_note: words.teacher } : {}), ...(sheet.can.head_note ? { head_note: words.head } : {}) });
      await reload();
      setOpen(null);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <ListTile index={3} title="Comments" note="Parents read these once the results are published.">
      {sheet.students.map((s) =>
        open?.user_id === s.user_id ? (
          <View key={s.user_id} style={{ gap: 12 }}>
            <Text variant="subhead">{nameOf(s)}</Text>
            {sheet.can.teacher_note && <TextField label="Class teacher" multiline maxLength={500} value={words.teacher} onChangeText={(teacher) => setWords({ ...words, teacher })} />}
            {sheet.can.head_note && <TextField label="Head of school" multiline maxLength={500} value={words.head} onChangeText={(head) => setWords({ ...words, head })} />}
            {!!problem && (
              <Text variant="footnote" color="danger">
                {problem}
              </Text>
            )}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Button size="sm" label="Save comment" loading={busy} onPress={save} />
              <Button size="sm" variant="text" label="Cancel" onPress={() => setOpen(null)} />
            </View>
          </View>
        ) : (
          <View key={s.user_id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48 }}>
            <View style={{ flex: 1 }}>
              <Text variant="subhead">{nameOf(s)}</Text>
              <Text variant="caption" color="text-subtle" numberOfLines={2}>
                {s.teacher_note ?? s.head_note ?? 'No comment yet'}
              </Text>
            </View>
            <Button
              size="sm"
              variant="text"
              label="Comment"
              accessibilityLabel={`Comment on ${nameOf(s)}`}
              onPress={() => {
                setWords({ teacher: s.teacher_note ?? '', head: s.head_note ?? '' });
                setProblem('');
                setOpen(s);
              }}
            />
          </View>
        )
      )}
    </ListTile>
  );
}

function Publishing({ sheet, reload }: { sheet: ResultSheet; reload: () => Promise<void> }) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const gaps = sheet.subjects.filter((s) => sheet.students.some((st) => totalOf(st.scores[s.lecturer_course_id]) === null)).map((s) => s.title);
  const run = async (work: () => Promise<unknown>) => {
    setAsking(false);
    setBusy(true);
    setProblem('');
    try {
      await work();
      await reload();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Tile index={1}>
      <Chip status={sheet.published_at ? 'success' : undefined} label={sheet.published_at ? `Published ${dayLabel(sheet.published_at)}` : 'Not published'} />
      <Text variant="footnote" color="text-muted">
        {sheet.published_at ? 'Students and their parents can see these.' : 'Only staff can see these until the school publishes them.'}
      </Text>
      {!!problem && (
        <Text variant="footnote" color="danger">
          {problem}
        </Text>
      )}
      {sheet.can.publish &&
        (sheet.published_at ? (
          <Button size="sm" variant="secondary" label="Unpublish to make changes" loading={busy} onPress={() => run(() => unpublishResults(sheet.class.id, sheet.term))} />
        ) : (
          <Button size="sm" label="Publish results" loading={busy} onPress={() => setAsking(true)} />
        ))}
      <ConfirmSheet
        visible={asking}
        title={`Publish ${sheet.class.name}, ${termName(sheet.term).toLowerCase()}?`}
        message={`${gaps.length ? `Some scores aren’t in yet: ${gaps.join(', ')}. ` : ''}Every student in the class and their linked parents are told straight away.`}
        confirmLabel={gaps.length ? 'Publish anyway' : 'Publish'}
        onConfirm={() => run(() => publishResults(sheet.class.id, sheet.term, gaps.length > 0))}
        onCancel={() => setAsking(false)}
      />
    </Tile>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  subjects: { gap: t.space[2] },
  student: { gap: t.space[2], paddingVertical: t.space[2] },
  name: { flexDirection: 'row', alignItems: 'baseline', gap: t.space[3] },
  boxes: { flexDirection: 'row', gap: t.space[3] },
  box: {
    ...t.type.body,
    color: t.colors.text,
    minHeight: t.size['touch-target'],
    marginTop: t.space[1],
    paddingHorizontal: t.space[3],
    borderWidth: 1,
    borderColor: t.colors['border-strong'],
    borderRadius: t.radius.md,
    backgroundColor: t.colors['surface-raised'],
  },
  bad: { borderColor: t.colors.danger },
}));
