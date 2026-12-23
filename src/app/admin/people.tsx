import React, { useState } from 'react';
import { View } from 'react-native';
import { BentoScreen, ListTile, TileRow } from '@/components/bento';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { Button, Chip, Skeleton, StateView, Text, TextField, makeStyles } from '@/theme';
import { useInstitution } from '@/context/institution-context';
import { useSchoolWords } from '@/context/school-words-context';
import { type SchoolWords } from '@/utils/school-words';
import { useLoaded } from '@/hooks/use-loaded';
import { getSchoolPeople, giveRole, removeRole, type SchoolPersonDTO } from '@/services/school-api';

/** What each role is for, in one line. */
const about = (words: SchoolWords): Record<string, string> => ({
  school_head: 'Sees the whole school, sends notices, asks for reviews and gives out roles.',
  quality_assurance: 'Sees the whole school and asks for reviews. Changes nothing.',
  faculty_admin: `Runs one ${words.faculty}: approves its ${words.teachers}, hands over ${words.courses}, answers reviews.`,
  department_admin: `Runs one department: approves its ${words.teachers}, hands over ${words.courses}, answers reviews.`,
  registry_officer: `Sees students, ${words.teachers} and ${words.courses}. Changes nothing.`,
  bursar: 'Sets school fees and records payments. Doesn’t see results.',
});

/** Who helps run the school, and giving someone a role by email. */
export default function SchoolPeopleScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { institutionId, hierarchy } = useInstitution();
  const { data, error, loading, reload } = useLoaded(institutionId, () => getSchoolPeople(institutionId!));
  const [adding, setAdding] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [unit, setUnit] = useState('');
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [invited, setInvited] = useState('');
  const [removing, setRemoving] = useState<SchoolPersonDTO | null>(null);

  const chosen = data?.roles.find((r) => r.role === role);
  const faculties = hierarchy?.faculties ?? [];
  const units = chosen?.unit === 'faculty' ? faculties : chosen?.unit === 'department' ? faculties.flatMap((f) => f.departments) : [];

  const save = async () => {
    setBusy(true);
    setProblem('');
    setInvited('');
    try {
      const done = await giveRole(institutionId!, { email: email.trim(), role, ...(unit ? { unit_id: unit } : {}), ...(title.trim() ? { title: title.trim() } : {}) });
      if ('invited' in done) setInvited(done.invited);
      setAdding(false);
      setEmail('');
      setRole('');
      setUnit('');
      setTitle('');
      await reload();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t save. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    const p = removing!;
    setRemoving(null);
    setProblem('');
    try {
      await removeRole(p.id);
      await reload();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t remove the role. Try again.');
    }
  };

  return (
    <BentoScreen back backTo="/institution" eyebrow={hierarchy?.code || 'School'} title="Roles" subtitle="Who helps run the school, and what each person can see." edges={['top', 'bottom']} onRefresh={reload}>
      {loading && <Skeleton height={200} rounded="lg" />}
      {error && <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />}
      {data && !adding && <Button block icon="person-add-outline" label="Give someone a role" onPress={() => setAdding(true)} />}
      {data && adding && (
        <ListTile title="New role" action={{ label: 'Cancel', onPress: () => setAdding(false) }}>
          <TextField label="Their email" help="No Zuri account yet? They get an email, and the role is waiting when they sign up." value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} />
          <Text variant="subhead">Role</Text>
          <View style={styles.chips}>
            {data.roles.map((r) => (
              <Chip
                key={r.role}
                role="radio"
                label={r.label}
                selected={role === r.role}
                onPress={() => {
                  setRole(r.role);
                  setUnit('');
                }}
              />
            ))}
          </View>
          {!!about(words)[role] && (
            <Text variant="footnote" color="text-muted">
              {about(words)[role]}
            </Text>
          )}
          {chosen?.unit && (
            <>
              <Text variant="subhead">{chosen.unit === 'faculty' ? `Which ${words.faculty}?` : 'Which department?'}</Text>
              {units.length ? (
                <View style={styles.chips}>
                  {units.map((u) => (
                    <Chip key={u.id} role="radio" label={u.name} selected={unit === u.id} onPress={() => setUnit(u.id)} />
                  ))}
                </View>
              ) : (
                <Text variant="footnote" color="text-muted">
                  Add one first, in Academics.
                </Text>
              )}
            </>
          )}
          {!!role && <TextField label="Their title (optional)" help={`Your school’s own words, like ${words.titleExample}.`} value={title} onChangeText={setTitle} maxLength={80} />}
          <Button block label="Give role" loading={busy} disabled={!email.trim() || !role || (!!chosen?.unit && !unit)} onPress={save} />
        </ListTile>
      )}
      {!!invited && (
        <Text variant="footnote" color="success" accessibilityLiveRegion="polite">
          {`Invited ${invited}. Their role is waiting when they sign up with that email.`}
        </Text>
      )}
      {!!problem && (
        <Text variant="footnote" color="danger" accessibilityLiveRegion="polite">
          {problem}
        </Text>
      )}
      {data && (
        <ListTile index={2} title="People">
          {data.people.map((p) => (
            <TileRow
              key={`${p.id}:${p.role}`}
              icon="person-outline"
              title={p.name ?? p.email ?? 'No name yet'}
              meta={[p.title ?? p.label, p.unit?.name, p.name ? p.email : null].filter(Boolean).join(' · ')}
              trailing={
                p.source === 'school' ? (
                  <Button size="sm" variant="text" label="Remove" accessibilityLabel={`Remove ${p.name ?? p.email} as ${p.label}`} onPress={() => setRemoving(p)} />
                ) : (
                  <Text variant="caption" color="text-subtle">
                    Set by Zuri
                  </Text>
                )
              }
            />
          ))}
        </ListTile>
      )}
      <ConfirmSheet
        visible={!!removing}
        title={`Remove ${removing?.name ?? 'this person'} as ${removing?.title ?? removing?.label}?`}
        message="They lose this access straight away. Their Zuri account and anything they teach stay."
        confirmLabel="Remove role"
        destructive
        onConfirm={remove}
        onCancel={() => setRemoving(null)}
      />
    </BentoScreen>
  );
}

const useStyles = makeStyles((t) => ({ chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] } }));
