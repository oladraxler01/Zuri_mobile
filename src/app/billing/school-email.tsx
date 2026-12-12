import React, { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Text, TextField, makeStyles, useTheme } from '@/theme';
import { ScreenShell } from '@/components/dashboard';
import { schoolEmailError, sendSchoolEmailCode, verifySchoolEmail } from '@/services/billing-api';

/**
 * Your plan → "Add your school email": for students whose university pays for Zuri
 * but who signed up with a personal email. A code goes to the school email; once it's
 * confirmed, the university's Zuri Plus applies to this account. If a separate Zuri
 * account already used the school email, its notes and recordings move into this one.
 */
export default function SchoolEmailScreen() {
  const styles = useStyles();
  const { colors, size } = useTheme();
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

  return (
    <ScreenShell back eyebrow="YOUR PLAN" title="School email" edges={['top', 'bottom']}>
      {done ? (
        <Card>
          <View style={styles.row}>
            <Ionicons name="checkmark-circle" size={size['icon-lg']} color={colors.success} />
            <Text variant="headline" style={styles.flex}>
              Your university’s Zuri Plus is on
            </Text>
          </View>
          <Text variant="callout" color="text-muted">
            {done.merged
              ? 'We also moved the notes, recordings and chats from your school-email account into this one.'
              : 'It covers this account for as long as your university’s plan runs.'}
          </Text>
          <Button label="Back to your plan" onPress={() => router.back()} block style={styles.top} />
        </Card>
      ) : (
        <View style={styles.stack}>
          <Text variant="callout" color="text-muted">
            If your university pays for Zuri, add the school email it gave us. We’ll send a code to check it’s yours.
          </Text>
          <TextField
            label="School email"
            placeholder="name@university.edu.ng"
            value={email}
            onChangeText={(t) => {
              setEmail(t);
              if (sentTo) setSentTo(null);
            }}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
          />
          {sentTo ? (
            <>
              <TextField
                label="Code"
                help={`We sent a 6-digit code to ${sentTo}. It lasts 15 minutes.`}
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                editable={!busy}
              />
              <Button label="Confirm" onPress={verify} loading={busy} disabled={code.length < 6} block />
              <Button label="Send a new code" variant="text" size="sm" onPress={send} disabled={busy} />
            </>
          ) : (
            <Button label="Send code" onPress={send} loading={busy} disabled={!email.includes('@')} block />
          )}
          {error ? (
            <View style={styles.row} accessibilityLiveRegion="polite">
              <Ionicons name="close-circle" size={size['icon-sm']} color={colors.danger} />
              <Text variant="footnote" color="danger" style={styles.flex}>
                {error}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </ScreenShell>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space[4] },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[2] },
  flex: { flex: 1 },
  top: { marginTop: t.space[3] },
}));
