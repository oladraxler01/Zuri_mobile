import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { BentoScreen, ListTile } from '@/components/bento';
import { BillView } from '@/components/records/bill-view';
import { Button, Chip, makeStyles, Skeleton, StateView, Text, TextField } from '@/theme';
import { useInstitution } from '@/context/institution-context';
import { useLoaded } from '@/hooks/use-loaded';
import { getStudentBill, METHODS, readMoney, recordPayment, sessionNow, termName, termNow } from '@/services/records-api';

const newKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** One student's fees, and recording money the school already received. */
export default function StudentFeesScreen() {
  const styles = useStyles();
  const { student, term: asked } = useLocalSearchParams<{ student: string; term?: string }>();
  const { institutionId, can } = useInstitution();
  const term = Number(asked) || termNow();
  const session = sessionNow();
  const { data, error, loading, reload } = useLoaded(institutionId ? `${institutionId}:${student}` : null, () => getStudentBill(institutionId!, student));
  // One key per form: a second tap, or a retry after a lost connection, is the same payment.
  const [form, setForm] = useState<{ key: string; amount: string; method: string; reference: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const save = async () => {
    const amount = readMoney(form!.amount);
    if (!amount) return setProblem('Enter the amount, like 50,000.');
    setBusy(true);
    setProblem('');
    try {
      await recordPayment(institutionId!, student, { session, term, amount, method: form!.method, client_key: form!.key, ...(form!.reference.trim() ? { reference: form!.reference.trim() } : {}) });
      setForm(null);
      await reload();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BentoScreen back backTo="/admin/fees" eyebrow="Fees" title={data?.name ?? 'Student'} edges={['top', 'bottom']} onRefresh={reload}>
      {loading && <Skeleton height={260} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {data && can('fees.manage') && !form && <Button block icon="add-outline" label="Record a payment" onPress={() => setForm({ key: newKey(), amount: '', method: 'transfer', reference: '' })} />}
      {form && (
        <ListTile title={`${termName(term)}, ${session}`} note="This only records money the school already received." action={{ label: 'Cancel', onPress: () => setForm(null) }}>
          <TextField label="Amount" keyboardType="decimal-pad" value={form.amount} onChangeText={(amount) => setForm({ ...form, amount })} />
          <View style={styles.chips}>
            {Object.entries(METHODS).map(([id, label]) => (
              <Chip key={id} role="radio" label={label} selected={form.method === id} onPress={() => setForm({ ...form, method: id })} />
            ))}
          </View>
          <TextField label="Reference (optional)" maxLength={120} value={form.reference} onChangeText={(reference) => setForm({ ...form, reference })} />
          {!!problem && (
            <Text variant="footnote" color="danger" accessibilityLiveRegion="polite">
              {problem}
            </Text>
          )}
          <Button block label="Record" loading={busy} onPress={save} />
        </ListTile>
      )}
      {data && <BillView bill={data} />}
    </BentoScreen>
  );
}

const useStyles = makeStyles((t) => ({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] } }));
