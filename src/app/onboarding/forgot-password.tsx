import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { PasswordField } from '@/components/auth/password-field';
import { Layer, leaveLayer, Mark, Statement, TextLink } from '@/components/layers';
import { MIN_PASSWORD_LENGTH, requestPasswordReset, resetPassword } from '@/services/auth-api';
import { Button, Text, TextField } from '@/theme';
import { isValidEmail } from '@/utils/validation';

/**
 * Forgot password, in two steps:
 *   1. email → POST /auth/forgot-password (emails a reset code)
 *   2. code + new password → POST /auth/reset-password
 */
export default function ForgotPasswordScreen() {
  const params = useLocalSearchParams<{ email?: string }>();
  const [step, setStep] = useState<'email' | 'reset' | 'done'>('email');
  const [email, setEmail] = useState(params.email ?? '');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const address = email.trim().toLowerCase();
  const signIn = () => router.replace('/onboarding/sign-in' as Href);

  const run = async (work: () => Promise<unknown>, next: typeof step, fallback: string) => {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      await work();
      setStep(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  };
  const send = () => {
    if (!isValidEmail(address)) return setError('Enter a valid email address.');
    run(() => requestPasswordReset(address), 'reset', 'We couldn’t send the reset email. Please try again.');
  };
  const reset = () => {
    if (!code.trim()) return setError('Enter the 6-digit code from the email.');
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`Your new password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
    run(() => resetPassword(email, code, password), 'done', 'We couldn’t reset your password. Please try again.');
  };

  const message = !!error && (
    <Text color="danger" accessibilityLiveRegion="polite">
      {error}
    </Text>
  );

  if (step === 'done') {
    return (
      <Layer focus footer={<Button label="Sign in" onPress={signIn} block />}>
        <Mark icon="checkmark" />
        <Statement>Password changed</Statement>
      </Layer>
    );
  }
  if (step === 'reset') {
    return (
      <Layer
        leave="back"
        onLeave={() => setStep('email')}
        title="Choose a new password"
        footer={
          <>
            <Button label="Save password" onPress={reset} loading={busy} block />
            <TextLink
              center
              label="Send another code"
              onPress={() => {
                setStep('email');
                setError('');
              }}
            />
          </>
        }
      >
        <Text color="text-muted">{`If ${address} has a Zuri account, we’ve emailed it a code. It works for 15 minutes. Check your spam folder too.`}</Text>
        <TextField label="Code from the email" value={code} onChangeText={setCode} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />
        <PasswordField
          label="New password"
          value={password}
          onChangeText={setPassword}
          placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
          autoComplete="new-password"
          textContentType="newPassword"
          returnKeyType="done"
          onSubmitEditing={reset}
        />
        {message}
      </Layer>
    );
  }
  return (
    <Layer leave="back" onLeave={() => leaveLayer('/onboarding/sign-in')} title="What’s your email?" footer={<Button label="Send code" onPress={send} loading={busy} block />}>
      <Text color="text-muted">We’ll send you a reset code.</Text>
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="name@example.com"
        keyboardType="email-address"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="send"
        onSubmitEditing={send}
      />
      {message}
    </Layer>
  );
}
