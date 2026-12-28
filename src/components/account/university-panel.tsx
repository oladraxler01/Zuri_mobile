import React, { useCallback, useEffect, useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Mark, Statement } from '@/components/layers';
import { Button, Text } from '@/theme';
import { useSession } from '@/context/session-context';
import { useAcademic } from '@/context/academic-context';
import { ApiError } from '@/services/api-client';
import {
  joinInstitution,
  listMemberships,
  serverInstitutionFor,
  switchInstitution,
  type Membership,
} from '@/services/membership-api';

/**
 * Settings → Connected university: link the student's Zuri account to their
 * university (POST /users/me/memberships as a student, then make it active with
 * /users/me/switch-institution), so university-wide features use the right school.
 */
export function UniversityAccountPanel() {
  const { user } = useSession();
  const { state, syncFromServer } = useAcademic();
  const [memberships, setMemberships] = useState<Membership[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const institutionId = serverInstitutionFor(state.university);
  const mine = memberships?.find((m) => m.institution_id === institutionId);

  const load = useCallback(async () => {
    setError('');
    try {
      setMemberships(await listMemberships());
    } catch (e) {
      setMemberships([]);
      setError(e instanceof Error ? e.message : 'Couldn’t load your university link.');
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  const connect = async () => {
    if (!institutionId) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      try {
        await joinInstitution(institutionId, state.matricNumber);
      } catch (e) {
        // Already linked: just make it active.
        if (!(e instanceof ApiError && e.status === 409)) throw e;
      }
      await switchInstitution(institutionId);
      await load();
      setMessage(`Your account is linked to ${state.university}.`);
      syncFromServer().catch(() => {});
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t link your university. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const needsJoin = !!user && memberships !== null && !!institutionId && (!mine || !mine.is_default);
  const chosen = !!state.university.trim();
  const words = !chosen
    ? { title: 'Which university?', body: 'Choose yours, then you can connect your account to it.' }
    : !user
    ? { title: 'Sign in first', body: 'Then you can connect your account to your university.' }
    : memberships === null
      ? { title: 'Checking…', body: '' }
      : !institutionId
        ? { title: 'Not on Zuri yet', body: 'Your courses and notes work as usual.' }
        : mine
          ? { title: 'You’re connected', body: mine.identifier ? `Matric number: ${mine.identifier}` : 'As a student.' }
          : { title: 'Connect your school account', body: 'Your timetable and class posts can then arrive by themselves, once your school sends them to Zuri.' };

  return (
    <Layer
      focus
      leave="back"
      leaveTo="/you/school"
      label={state.university || undefined}
      footer={!chosen ? <Button label="Choose your university" onPress={() => router.push('/profile/university' as Href)} block /> : needsJoin ? <Button label={mine ? 'Make this my main university' : 'Connect'} loading={busy} onPress={connect} block /> : undefined}
    >
      {mine && <Mark icon="checkmark" />}
      <Statement>{words.title}</Statement>
      {!!words.body && <Text color="text-muted">{words.body}</Text>}
      {!!(error || message) && (
        <Text color={error ? 'danger' : 'text-muted'} accessibilityLiveRegion="polite">
          {error || message}
        </Text>
      )}
    </Layer>
  );
}
