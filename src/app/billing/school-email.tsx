import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Mark, Statement, TextLink } from '@/components/layers';
import { Button, Text, TextField } from '@/theme';
import { schoolEmailError, sendSchoolEmailCode, verifySchoolEmail } from '@/services/billing-api';

/**
 * Your plan → "Add your school email": for students whose university pays for Zuri
 * but who signed up with a personal email. A code goes to the school email; once it's
 * confirmed, the university's Zuri Plus applies to this account. If a separate Zuri
 * account already used the school email, its notes and recordings move into this one.
 */
export default function SchoolEmailScreen() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ merged: boolean } | null>(null);

  const send = async () => {
    const e = email.trim().toLowerCase();
    if (!e.includes('@') || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await sendSchoolEmailCode(e);
      setSentTo(r.email || e);
      setCode('');
    } catch (err) {
      setError(schoolEmailError(err));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!sentTo || code.trim().length < 6 || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await verifySchoolEmail(sentTo, code.trim());
      setDone({ merged: !!r.merge });
    } catch (err) {
      setError(schoolEmailError(err));
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <Layer focus leave="close" leaveTo="/billing" footer={<Button label="Done" onPress={() => router.replace('/billing' as Href)} block />}>
        <Mark icon="checkmark" />
        <Statement>Your university’s Zuri Plus is on</Statement>
        <Text color="text-muted">
          {done.merged ? 'We also moved the notes, recordings and chats from your school-email account into this one.' : 'It stays on for as long as your university’s plan runs.'}
        </Text>
      </Layer>
    );
  }
  if (sentTo) {
    return (
      <Layer
        leave="back"
        onLeave={() => setSentTo(null)}
        title="Enter the code"
        footer={
          <>
            <Button label="Confirm" onPress={verify} loading={busy} disabled={code.length < 6} block />
            <TextLink center label="Send a new code" onPress={send} />
          </>
        }
      >
        <TextField
          label="6-digit code"
          help={`Sent to ${sentTo}. It lasts 15 minutes.`}
          error={error || undefined}
          value={code}
          onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          editable={!busy}
        />
      </Layer>
    );
  }
  return (
    <Layer leave="back" leaveTo="/billing" title="What’s your school email?" footer={<Button label="Send code" onPress={send} loading={busy} disabled={!email.includes('@')} block />}>
      <TextField
        label="School email"
        placeholder="name@university.edu.ng"
        error={error || undefined}
        value={email}
        onChangeText={setEmail}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        editable={!busy}
      />
    </Layer>
  );
}
