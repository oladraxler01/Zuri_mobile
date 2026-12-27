import React, { useState } from 'react';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { PasswordField } from '@/components/auth/password-field';
import { Layer, leaveLayer, Mark, Statement, TextLink } from '@/components/layers';
import { Button, Text } from '@/theme';
import { changePassword, MIN_PASSWORD_LENGTH } from '@/services/auth-api';
import { useSession } from '@/context/session-context';

/** Settings → Account → Change password (POST /users/me/change-password). */
export default function ChangePasswordScreen() {
  const { user } = useSession();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const save = async () => {
    if (busy) return;
    if (!current) return setError('Enter your current password.');
    if (next.length < MIN_PASSWORD_LENGTH) return setError(`Your new password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
    if (next === current) return setError('Choose a password different from your current one.');
    setError('');
    setBusy(true);
    try {
      await changePassword(current, next);
      setDone(true);
      setCurrent('');
      setNext('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We couldn’t change your password. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const leave = () => leaveLayer('/settings/account');

  if (!user || done) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={<Button label="Done" onPress={leave} block />}>
        {done && <Mark icon="checkmark" />}
        <Statement>{done ? 'Password changed' : 'Sign in first'}</Statement>
        {done && <Text color="text-muted">Use the new one next time you sign in.</Text>}
      </Layer>
    );
  }
  return (
    <Layer
      leave="back"
      onLeave={leave}
      title="New password"
      footer={
        <>
          <Button label="Save" onPress={save} loading={busy} block />
          <TextLink center label="I forgot it" onPress={() => router.push({ pathname: '/onboarding/forgot-password', params: { email: user.email } } as Href)} />
        </>
      }
    >
      <PasswordField label="Current password" value={current} onChangeText={setCurrent} autoComplete="current-password" textContentType="password" />
      <PasswordField
        label="New password"
        value={next}
        onChangeText={setNext}
        help={`At least ${MIN_PASSWORD_LENGTH} characters`}
        error={error || undefined}
        autoComplete="new-password"
        textContentType="newPassword"
        onSubmitEditing={save}
      />
    </Layer>
  );
}
