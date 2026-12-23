import React, { useCallback, useEffect, useState } from 'react';
import { View, ActivityIndicator, Alert, Share } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import type { Href } from 'expo-router';
import { Button, Card, ListGroup, ListRow, StateView, Text, TextField, makeStyles, useTheme } from '@/theme';
import { ScreenShell } from '@/components/dashboard';
import { useSession } from '@/context/session-context';
import { useNetwork } from '@/context/network-context';
import { PersonSheet } from '@/components/sharing/person-sheet';
import { loadJSON, saveJSON } from '@/utils/storage';
import {
  addContact,
  contactAction,
  getMe,
  inviteMessage,
  listContacts,
  myInvites,
  newInvite,
  personLabel,
  removeContact,
  setUsername,
  type ContactDTO,
  type InviteDTO,
  type PersonCard,
} from '@/services/people-api';
import { useSchoolWords } from '@/context/school-words-context';

const CACHE_KEY = 'zuri.people.contacts.v1';

/**
 * People: your username, your contacts, requests, and invite codes. Contacts
 * live on the server; the last list is kept on the phone to show offline.
 */
export default function PeopleScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const [me, setMe] = useState<PersonCard | null>(null);
  const [contacts, setContacts] = useState<ContactDTO[] | null>(null);
  const [invite, setInvite] = useState<InviteDTO | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [who, setWho] = useState('');
  const [whoMsg, setWhoMsg] = useState('');
  const [code, setCode] = useState('');
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [nameErr, setNameErr] = useState('');

  useEffect(() => {
    loadJSON<ContactDTO[]>(CACHE_KEY).then((c) => c && setContacts((x) => x ?? c));
  }, []);

  const load = useCallback(async () => {
    if (!user || !isOnline) return;
    setError('');
    try {
      const [m, cs, inv] = await Promise.all([getMe(), listContacts(), myInvites()]);
      setMe(m);
      setContacts(cs);
      saveJSON(CACHE_KEY, cs);
      setInvite(inv[0] ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t load your contacts.');
    }
  }, [user, isOnline]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      await load();
    } catch (e) {
      Alert.alert('That didn’t work', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const add = async () => {
    if (!who.trim()) return;
    setBusy('add');
    setWhoMsg('');
    try {
      const c = await addContact(who);
      setWhoMsg(c.status === 'accepted' ? `You and ${personLabel(c)} are now contacts.` : `Request sent to ${personLabel(c)}.`);
      setWho('');
      await load();
    } catch (e) {
      setWhoMsg(e instanceof Error ? e.message : 'No one found.');
    } finally {
      setBusy(null);
    }
  };

  const saveName = async () => {
    setNameErr('');
    setBusy('name');
    try {
      setMe(await setUsername(name.trim() || null));
      setEditing(false);
    } catch (e) {
      setNameErr(e instanceof Error ? e.message : 'Couldn’t save that username.');
    } finally {
      setBusy(null);
    }
  };

  const shareCode = async () => {
    let inv = invite;
    if (!inv) {
      setBusy('invite');
      try {
        inv = await newInvite();
        setInvite(inv);
      } catch (e) {
        Alert.alert('Couldn’t make a code', e instanceof Error ? e.message : 'Please try again.');
        return;
      } finally {
        setBusy(null);
      }
    }
    Share.share({ message: inviteMessage(inv.code) }).catch(() => {});
  };

  const [managing, setManaging] = useState<{ person: ContactDTO } | null>(null);

  // Someone who keeps asking can be blocked straight from their request.
  const turnDown = (c: ContactDTO) =>
    Alert.alert(`Decline ${personLabel(c)}?`, 'Block them too if you don’t want them to ask again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Decline and block', style: 'destructive', onPress: () => act(c.user_id, () => contactAction(c.user_id, 'block')) },
      { text: 'Decline', onPress: () => act(c.user_id, () => contactAction(c.user_id, 'decline')) },
    ]);

  const incoming = (contacts ?? []).filter((c) => c.status === 'incoming');
  const sent = (contacts ?? []).filter((c) => c.status === 'requested');
  const accepted = (contacts ?? []).filter((c) => c.status === 'accepted');
  const blocked = (contacts ?? []).filter((c) => c.status === 'blocked');

  return (
    <ScreenShell back eyebrow="PEOPLE" title="People" edges={['top', 'bottom']}>
      <Text variant="callout" color="text-muted">
        Add classmates and {words.teachers}, then send them notes, flashcards, quizzes and files.
      </Text>

      {!user ? (
        <StateView kind="empty" icon="people-outline" title="Sign in first" body="Sign in to add people and see your contacts." />
      ) : (
        <>
          {!isOnline && <StateView kind="offline" body="You’re offline. This is your last saved contact list; changes need a connection." />}
          {!!error && <StateView kind="error" body={error} actionLabel="Try again" onAction={load} />}

          {isOnline && (
            <Card eyebrow="YOUR USERNAME">
              {editing ? (
                <View style={styles.stack}>
                  <TextField
                    label="Username"
                    value={name}
                    onChangeText={setName}
                    autoCapitalize="none"
                    autoCorrect={false}
                    placeholder="e.g. ada_obi"
                    help="Letters, numbers, dots and underscores. People can find you by it."
                    error={nameErr || undefined}
                  />
                  <View style={styles.row}>
                    <Button label="Save" onPress={saveName} loading={busy === 'name'} />
                    <Button label="Cancel" variant="secondary" onPress={() => setEditing(false)} />
                  </View>
                </View>
              ) : (
                <View style={styles.rowSpread}>
                  <Text variant="headline">{me?.username ? `@${me.username}` : 'Not set'}</Text>
                  <Button
                    label={me?.username ? 'Change' : 'Set one'}
                    variant="secondary"
                    size="sm"
                    onPress={() => {
                      setName(me?.username ?? '');
                      setEditing(true);
                    }}
                  />
                </View>
              )}
            </Card>
          )}

          {isOnline && (
            <Card eyebrow="ADD SOMEONE">
              <View style={styles.stack}>
                <TextField
                  label="Username or email"
                  value={who}
                  onChangeText={setWho}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="email-address"
                  placeholder="@username or name@school.edu"
                  help={whoMsg || 'Type their exact username or email.'}
                  returnKeyType="send"
                  onSubmitEditing={add}
                />
                <Button label="Send request" icon="person-add-outline" onPress={add} loading={busy === 'add'} disabled={!who.trim()} />
              </View>
            </Card>
          )}

          {isOnline && (
            <Card eyebrow="INVITE CODE">
              <View style={styles.stack}>
                <Text variant="footnote" color="text-muted">
                  {invite ? `Your code: ${invite.code}. Anyone who enters it becomes your contact.` : 'Make a code to send to a friend; anyone who enters it becomes your contact.'}
                </Text>
                <Button label={invite ? 'Share my code' : 'Make a code'} icon="share-outline" variant="tonal" onPress={shareCode} loading={busy === 'invite'} />
                <TextField label="Have a code?" value={code} onChangeText={(v) => setCode(v.toUpperCase())} autoCapitalize="characters" autoCorrect={false} placeholder="8 letters and numbers" />
                <Button
                  label="Use code"
                  variant="secondary"
                  disabled={code.trim().length < 6}
                  onPress={() => router.push(`/i/${code.trim()}` as Href)}
                />
              </View>
            </Card>
          )}

          {contacts === null ? (
            <ActivityIndicator color={colors.text} style={styles.loading} />
          ) : (
            <>
              {incoming.length > 0 && (
                <Section title="Requests">
                  {incoming.map((c) => (
                    <ListRow
                      key={c.user_id}
                      icon="person-add-outline"
                      title={personLabel(c)}
                      meta={c.username ? `@${c.username} wants to add you` : 'Wants to add you'}
                      trailing={
                        <View style={styles.row}>
                          <Button label="Accept" size="sm" disabled={!isOnline} loading={busy === c.user_id} onPress={() => act(c.user_id, () => contactAction(c.user_id, 'accept'))} />
                          <Button label="Decline" size="sm" variant="secondary" disabled={!isOnline} onPress={() => turnDown(c)} />
                        </View>
                      }
                    />
                  ))}
                </Section>
              )}

              <Section title="Contacts">
                {accepted.length ? (
                  accepted.map((c) => (
                    <ListRow
                      key={c.user_id}
                      icon="person-outline"
                      title={personLabel(c)}
                      meta={c.username ? `@${c.username}` : undefined}
                      onPress={isOnline ? () => setManaging({ person: c }) : undefined}
                    />
                  ))
                ) : (
                  <StateView kind="empty" icon="people-outline" title="No contacts yet" body="Add someone by username or email, or share your invite code." />
                )}
              </Section>

              {sent.length > 0 && (
                <Section title="Waiting for an answer">
                  {sent.map((c) => (
                    <ListRow
                      key={c.user_id}
                      icon="time-outline"
                      title={personLabel(c)}
                      meta="Request sent"
                      trailing={<Button label="Cancel" size="sm" variant="secondary" disabled={!isOnline} onPress={() => act(c.user_id, () => removeContact(c.user_id))} />}
                    />
                  ))}
                </Section>
              )}

              {blocked.length > 0 && (
                <Section title="Blocked">
                  {blocked.map((c) => (
                    <ListRow
                      key={c.user_id}
                      icon="ban-outline"
                      title={personLabel(c)}
                      trailing={<Button label="Unblock" size="sm" variant="secondary" disabled={!isOnline} onPress={() => act(c.user_id, () => removeContact(c.user_id))} />}
                    />
                  ))}
                </Section>
              )}
            </>
          )}
        </>
      )}
      <PersonSheet
        target={managing}
        onClose={() => setManaging(null)}
        onChanged={load}
        extra={managing ? { label: 'Remove contact', onPress: () => act(managing.person.user_id, () => removeContact(managing.person.user_id)) } : undefined}
      />
    </ScreenShell>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.section}>
      <Text variant="caption" color="text-subtle">
        {title.toUpperCase()}
      </Text>
      <ListGroup>{children}</ListGroup>
    </View>
  );
}

const useStyles = makeStyles(({ space }) => ({
  stack: { gap: space[3] },
  row: { flexDirection: 'row', gap: space[2] },
  rowSpread: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  section: { gap: space[2] },
  loading: { marginVertical: space[6] },
}));
