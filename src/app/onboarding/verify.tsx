import React, { useEffect, useState } from 'react';

import { router, useLocalSearchParams, type Href } from 'expo-router';
import { askFirst } from '@/services/ask-first';
import { Layer, leaveLayer, TextLink } from '@/components/layers';
import { useAfterSignIn } from '@/hooks/use-after-sign-in';
import { getPendingSignIn, login, resendVerification, setPendingSignIn, verifyEmail } from '@/services/auth-api';
import { Button, Text, TextField } from '@/theme';

const WAIT_SECONDS = 45;

/** The code from the email, in one box, so it can be pasted or filled in by the phone. */
export default function VerifyEmailScreen() {
  const params = useLocalSearchParams<{ email?: string; userId?: string }>();
  const afterSignIn = useAfterSignIn();
  const [code, setCode] = useState('');
  const [wait, setWait] = useState(WAIT_SECONDS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const waiting = wait > 0;
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => setWait((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, [waiting]);

  const resend = async () => {
    setWait(WAIT_SECONDS);
    setCode('');
    setError('');
    if (!params.email) return;
    try {
      await resendVerification(params.email);
      setSent(true);
    } catch (e) {
      setWait(0);
      setError(e instanceof Error ? e.message : 'We couldn’t send a new code. Please try again.');
    }
  };

  const verify = async () => {
    if (busy) return;
    if (code.length !== 6) return setError('Enter all 6 digits from the email we sent you.');
    const pending = getPendingSignIn();
    const userId = params.userId || pending?.userId;
    if (!userId) return setError('Something went wrong. Please sign in again to get a new code.');
    setError('');
    setBusy(true);
    try {
      await verifyEmail(userId, code);
    } catch (e) {
      setBusy(false);
      return setError(e instanceof Error ? e.message : 'We couldn’t verify that code. Please try again.');
    }
    // Verified. Sign in with the details from the previous screen (kept in memory only).
    try {
      if (!pending) throw new Error('no-credentials');
      const result = await login(pending.email, pending.password);
      if (result.status !== 'signed-in') throw new Error('not-signed-in');
      setPendingSignIn(null);
      await afterSignIn(result.user, { freshStart: result.freshStart });
    } catch {
      askFirst('Email confirmed', 'Please sign in to continue.');
      router.replace('/onboarding/sign-in' as Href);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Layer
      leave="back"
      onLeave={() => leaveLayer('/onboarding/welcome')}
      title="Enter the code we sent you"
      footer={
        <>
          <Button label="Verify" onPress={verify} loading={busy} block />
          {waiting ? (
            <Text variant="footnote" color="text-muted" style={{ textAlign: 'center', paddingVertical: 14 }}>
              {`Send it again in ${wait}s`}
            </Text>
          ) : (
            <TextLink center label="Send it again" onPress={resend} />
          )}
        </>
      }
    >
      {!!params.email && <Text color="text-muted">{`${sent ? 'A new code went' : 'It went'} to ${params.email}. Check your spam folder too.`}</Text>}
      <TextField
        label="6-digit code"
        value={code}
        onChangeText={(t) => {
          setCode(t.replace(/\D/g, '').slice(0, 6));
          setError('');
        }}
        keyboardType="number-pad"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        autoFocus
        error={error || undefined}
        onSubmitEditing={verify}
      />
    </Layer>
  );
}
