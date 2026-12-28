import React, { useState } from 'react';
import { Layer, OneNumber, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { PickSheet } from '@/components/ui/pick-sheet';
import { useSession } from '@/context/session-context';
import { useLoaded } from '@/hooks/use-loaded';
import { getMyResults, termName, type ReportCard } from '@/services/records-api';
import { BottomSheet, Text } from '@/theme';

const nameOf = (c: ReportCard) => `${termName(c.term)}, ${c.session}`;

/** A secondary school student's report card: the average, then each subject. */
export default function MyResultsScreen() {
  const { user } = useSession();
  const { data, error, loading, reload } = useLoaded(user?.id ?? null, getMyResults);
  const [picked, setPicked] = useState('');
  const [code, setCode] = useState('');
  const [sheet, setSheet] = useSheet<'term' | 'subject' | 'comments'>();
  const close = () => setSheet(null);

  if (!data?.length) {
    return (
      <Layer focus leave="back" leaveTo="/you/school">
        <Statement>{loading ? 'Opening your report card…' : error ? 'That didn’t load' : 'No report card yet'}</Statement>
        {!loading && <Text color="text-muted">{error || 'It shows here when the school publishes the term’s results.'}</Text>}
        {!!error && <TextLink label="Try again" onPress={reload} />}
      </Layer>
    );
  }
  const card = data.find((c) => c.id === picked) ?? data[0];
  const subject = card.subjects.find((s) => s.code === code);
  return (
    <>
      <Layer leave="back" leaveTo="/you/school" label={nameOf(card)} title="Report card" onRefresh={reload}>
        {card.average === null ? <Text color="text-muted">Not every result is in yet.</Text> : <OneNumber value={String(card.average)} label="average" />}
        <Rows>
          {card.subjects.map((s) => (
            <Row
              key={s.code}
              title={s.title}
              hint={s.total === null ? 'Not complete' : [s.total, s.grade, s.word].filter((x) => x !== null && x !== '').join(' · ')}
              accessibilityLabel={`${s.title}: ${s.total === null ? 'not complete' : `${s.total}, ${[s.grade, s.word].filter(Boolean).join(', ')}`}`}
              onPress={() => {
                setCode(s.code);
                setSheet('subject');
              }}
            />
          ))}
        </Rows>
        {!!(card.teacher_note || card.head_note) && <TextLink label="Read the comments" onPress={() => setSheet('comments')} />}
        {data.length > 1 && <TextLink label="See another term" onPress={() => setSheet('term')} />}
      </Layer>
      <BottomSheet visible={sheet === 'subject'} onDismiss={close} title={subject?.title ?? ''} primary={{ label: 'OK', onPress: close }}>
        <Rows>
          {card.components.map((c, i) => (
            <Row key={c.name} title={c.name} hint={`${subject?.scores[i] ?? '–'} out of ${c.max}`} />
          ))}
          {subject && subject.class_average !== null && <Row title="Class average" hint={String(subject.class_average)} />}
        </Rows>
      </BottomSheet>
      <BottomSheet visible={sheet === 'comments'} onDismiss={close} title="Comments" primary={{ label: 'OK', onPress: close }}>
        {!!card.teacher_note && <Text>{`Class teacher: ${card.teacher_note}`}</Text>}
        {!!card.head_note && <Text>{`Head of school: ${card.head_note}`}</Text>}
      </BottomSheet>
      <PickSheet visible={sheet === 'term'} title="Which term?" options={data.map((c) => ({ key: c.id, label: nameOf(c) }))} value={card.id} onPick={setPicked} onDismiss={close} />
    </>
  );
}
