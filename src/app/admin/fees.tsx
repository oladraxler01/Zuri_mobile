import React, { useState } from 'react';
import { View } from 'react-native';
import { router, type Href } from 'expo-router';
import { BentoScreen, ListTile, NumberTile, Pair, TileRow } from '@/components/bento';
import { Chip, makeStyles, Skeleton, StateView, Text, TextField } from '@/theme';
import { useInstitution } from '@/context/institution-context';
import { useLoaded } from '@/hooks/use-loaded';
import { getFeeStudents, money, sessionNow, termName, termNow, TERMS } from '@/services/records-api';

const PAGE = 40;

/** Who owes what this term. Setting fees is on the website; a payment can be recorded here. */
export default function FeesScreen() {
  const styles = useStyles();
  const { institutionId, can } = useInstitution();
  const [term, setTerm] = useState(termNow());
  const [search, setSearch] = useState('');
  const [owing, setOwing] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const session = sessionNow();
  const { data, error, loading, reload } = useLoaded(institutionId ? `${institutionId}:${session}:${term}` : null, () => getFeeStudents(institutionId!, session, term));
  const q = search.trim().toLowerCase();
  const found = (data?.students ?? []).filter((s) => (!owing || s.left > 0) && (!q || `${s.name ?? ''} ${s.admission_number ?? ''} ${s.class_name}`.toLowerCase().includes(q)));
  return (
    <BentoScreen back backTo="/institution" eyebrow={session} title="Fees" edges={['top', 'bottom']} onRefresh={reload}>
      <View style={styles.chips}>
        {TERMS.map((t) => (
          <Chip key={t} role="radio" label={termName(t)} selected={term === t} onPress={() => setTerm(t)} />
        ))}
      </View>
      {loading && <Skeleton height={260} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {data && !data.students.length && <StateView kind="empty" icon="receipt-outline" title="No students in classes yet" body="Fees go by class. Put students in classes on the website first." />}
      {!!data?.students.length && (
        <>
          <Pair>
            <NumberTile index={1} tone="tint" label="Paid" value={money(data.paid, data.currency)} note={`of ${money(data.total, data.currency)}`} />
            <NumberTile index={2} label="Still owing" value={`${data.owing}`} note={data.owing === 1 ? 'student' : 'students'} />
          </Pair>
          <TextField label="Find a student" value={search} onChangeText={setSearch} autoCorrect={false} />
          <Chip label="Only those who owe" selected={owing} onPress={() => setOwing((o) => !o)} />
          <ListTile index={3} title="Students" action={found.length > shown ? { label: 'Show more', onPress: () => setShown((n) => n + PAGE) } : undefined}>
            {found.slice(0, shown).map((s) => (
              <TileRow
                key={s.user_id}
                icon="person-outline"
                title={s.name ?? s.admission_number ?? 'No name yet'}
                meta={`${s.class_name} · ${s.left > 0 ? `${money(s.left, data.currency)} left` : s.total ? 'Paid' : 'No fees'}`}
                onPress={() => router.push({ pathname: '/admin/fee/[student]', params: { student: s.user_id, term: String(term) } } as unknown as Href)}
              />
            ))}
            {!found.length && (
              <Text variant="callout" color="text-muted">
                No student matches.
              </Text>
            )}
          </ListTile>
        </>
      )}
      {can('fees.manage') && (
        <Text variant="footnote" color="text-muted">
          Set what each term costs, give discounts and cancel receipts on the Zuri website, under School, Fees.
        </Text>
      )}
    </BentoScreen>
  );
}

const useStyles = makeStyles((t) => ({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] } }));
