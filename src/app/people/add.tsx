import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { useNetwork } from '@/context/network-context';
import { addContact, getMe, personLabel, setUsername } from '@/services/people-api';
import { BottomSheet, Button, Text, TextField } from '@/theme';

/** One box: their username or email. A code or your own username is one tap further. */
export default function AddPersonScreen() {
  const { isOnline } = useNetwork();
  const [who, setWho] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState('');
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useSheet<'code' | 'username'>();
  const [text, setText] = useState('');
  const [sheetError, setSheetError] = useState('');

  const send = async () => {
    if (!who.trim() || busy) return;
    setBusy(true);
    setError('');
    setSent('');
    try {
      const c = await addContact(who);
      setSent(c.status === 'accepted' ? `You’re connected with ${personLabel(c)}.` : `Request sent to ${personLabel(c)}.`);
      setWho('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No one found.');
    } finally {
      setBusy(false);
    }
  };

  const openUsername = async () => {
    setText('');
    setSheetError('');
    setSheet('username');
    getMe()
      .then((me) => setText((now) => now || (me.username ?? '')))
      .catch(() => {});
  };
  const saveUsername = async () => {
    setBusy(true);
    setSheetError('');
    try {
      await setUsername(text.trim() || null);
      setSheet(null);
    } catch (e) {
      setSheetError(e instanceof Error ? e.message : 'That didn’t save.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Layer
        leave="back"
        leaveTo="/people"
        title="Add someone"
        footer={
          <>
            <Button label="Send request" onPress={send} loading={busy && !sheet} disabled={!who.trim() || !isOnline} block />
            <Button variant="secondary" label="Share my invite code" onPress={() => router.push('/people/invite' as Href)} block />
          </>
        }
      >
        <TextField
          label="Username or email"
          value={who}
          onChangeText={(v) => {
            setWho(v);
            setError('');
          }}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          error={error || undefined}
          returnKeyType="send"
          onSubmitEditing={send}
        />
        {!isOnline && <Text color="text-muted">You’re offline. This needs a connection.</Text>}
        {!!sent && <Text accessibilityLiveRegion="polite">{sent}</Text>}
        <TextLink
          label="I have a code"
          onPress={() => {
            setText('');
            setSheet('code');
          }}
        />
        <TextLink label="My username" onPress={openUsername} />
      </Layer>
      <BottomSheet
        visible={sheet === 'code'}
        onDismiss={() => setSheet(null)}
        title="Enter their code"
        primary={{
          label: 'Continue',
          disabled: text.trim().length < 6,
          onPress: () => {
            setSheet(null);
            router.push(`/i/${text.trim()}` as Href);
          },
        }}
      >
        <TextField label="8 letters and numbers" value={text} onChangeText={(v) => setText(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'username'} onDismiss={() => setSheet(null)} title="My username" primary={{ label: 'Save', loading: busy, onPress: saveUsername }}>
        <TextField label="People can find you by it" value={text} onChangeText={setText} autoCapitalize="none" autoCorrect={false} placeholder="e.g. ada_obi" help="Letters, numbers, dots and underscores" error={sheetError || undefined} />
      </BottomSheet>
    </>
  );
}
