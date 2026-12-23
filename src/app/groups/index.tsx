import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import type { Href } from 'expo-router';
import { Button, Card, Chip, ListGroup, ListRow, StateView, Text, TextField, makeStyles, useTheme } from '@/theme';
import { ScreenShell } from '@/components/dashboard';
import { useSession } from '@/context/session-context';
import { useNetwork } from '@/context/network-context';
import { loadJSON, saveJSON } from '@/utils/storage';
import { findGroups, groupAction, isInviteCode, listGroups, type GroupCardDTO } from '@/services/groups-api';
import { useSchoolWords } from '@/context/school-words-context';
import { capital, reword } from '@/utils/school-words';

const CACHE_KEY = 'zuri.groups.mine.v1';

const groupHref = (id: string) => ({ pathname: '/groups/[id]', params: { id } }) as unknown as Href;

/**
 * Course groups: the courses you teach or have joined, invitations, requests
 * waiting for the lecturer, and joining by course code or invite code.
 */
export default function GroupsScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const [groups, setGroups] = useState<GroupCardDTO[] | null>(null);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [found, setFound] = useState<GroupCardDTO[] | null>(null);
  const [findMsg, setFindMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    loadJSON<GroupCardDTO[]>(CACHE_KEY).then((g) => g && setGroups((x) => x ?? g));
  }, []);

  const load = useCallback(async () => {
    if (!user || !isOnline) return;
    setError('');
    try {
      const g = await listGroups();
      setGroups(g);
      saveJSON(CACHE_KEY, g);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Couldn’t load your ${words.courses}.`);
    }
  }, [user, isOnline]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const search = async () => {
    const v = code.trim();
    if (!v) return;
    // An 8-character invite code opens the invite screen.
    if (isInviteCode(v)) {
      router.push(`/i/${v.toUpperCase()}` as Href);
      return;
    }
    setBusy('find');
    setFindMsg('');
    try {
      const r = await findGroups(v);
      setFound(r);
      if (!r.length) setFindMsg(`No ${words.course} with that code at your school yet. Check the code, or ask your ${words.teacher} for an invite code.`);
    } catch (e) {
      setFindMsg(e instanceof Error ? reword(e.message, words) : 'Couldn’t search.');
    } finally {
      setBusy(null);
    }
  };

  const act = async (g: GroupCardDTO, action: 'join' | 'accept' | 'leave') => {
    setBusy(g.id);
    try {
      const card = await groupAction(g.id, action);
      setFound((f) => f && f.map((x) => (x.id === g.id ? { ...x, ...card } : x)));
      await load();
      if (action === 'join' && card.my_status === 'requested') {
        Alert.alert('Request sent', `${g.code}’s ${words.teacher} will approve you. You’ll get a notification.`);
      }
    } catch (e) {
      Alert.alert('That didn’t work', e instanceof Error ? reword(e.message, words) : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const confirmLeave = (g: GroupCardDTO) =>
    Alert.alert(`Leave ${g.code}?`, 'You’ll stop seeing what the class shares.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => act(g, 'leave') },
    ]);

  const mine = groups ?? [];
  const active = mine.filter((g) => g.my_status === 'active');
  const invited = mine.filter((g) => g.my_status === 'invited');
  const waiting = mine.filter((g) => g.my_status === 'requested');

  return (
    <ScreenShell back eyebrow={words.courses.toUpperCase()} title={`${capital(words.course)} groups`} edges={['top', 'bottom']}>
      <Text variant="callout" color="text-muted">
        Join your {words.teachers}’ {words.courses} to get their posts, and share recordings, notes and files with the class.
      </Text>

      {!user ? (
        <StateView kind="empty" icon="people-outline" title="Sign in first" body={`Sign in to join your ${words.courses}.`} />
      ) : (
        <>
          {!isOnline && <StateView kind="offline" body="You’re offline. This is your last saved list; joining needs a connection." />}
          {!!error && <StateView kind="error" body={reword(error, words)} actionLabel="Try again" onAction={load} />}

          {isOnline && (
            <Card eyebrow={`JOIN A ${words.course.toUpperCase()}`}>
              <View style={styles.stack}>
                <TextField
                  label={`${capital(words.course)} code or invite code`}
                  value={code}
                  onChangeText={(v) => {
                    setCode(v);
                    setFound(null);
                    setFindMsg('');
                  }}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  placeholder={`e.g. ${words.codeExample}`}
                  help={findMsg || `A ${words.course} code finds it at your school; an 8-letter invite code joins straight away.`}
                  returnKeyType="search"
                  onSubmitEditing={search}
                />
                <Button label="Find" icon="search-outline" onPress={search} loading={busy === 'find'} disabled={!code.trim()} />
                {!!found?.length && (
                  <ListGroup>
                    {found.map((g) => (
                      <ListRow
                        key={g.id}
                        icon="school-outline"
                        title={`${g.code} · ${g.title}`}
                        meta={[g.lecturer_name, `${g.members} ${g.members === 1 ? 'member' : 'members'}`].filter(Boolean).join(' · ')}
                        trailing={
                          g.my_status === 'active' ? (
                            <Chip label="Joined" status="success" />
                          ) : g.my_status === 'requested' ? (
                            <Chip label="Asked" status="warning" />
                          ) : g.my_status === 'invited' ? (
                            <Button label="Accept" size="sm" loading={busy === g.id} onPress={() => act(g, 'accept')} />
                          ) : (
                            <Button label="Ask to join" size="sm" loading={busy === g.id} onPress={() => act(g, 'join')} />
                          )
                        }
                      />
                    ))}
                  </ListGroup>
                )}
              </View>
            </Card>
          )}

          {groups === null ? (
            <ActivityIndicator color={colors.text} style={styles.loading} />
          ) : (
            <>
              {invited.length > 0 && (
                <Section title="Invitations">
                  {invited.map((g) => (
                    <ListRow
                      key={g.id}
                      icon="mail-outline"
                      title={`${g.code} · ${g.title}`}
                      meta={g.lecturer_name ? `From ${g.lecturer_name}` : 'You’ve been invited'}
                      trailing={<Button label="Accept" size="sm" disabled={!isOnline} loading={busy === g.id} onPress={() => act(g, 'accept')} />}
                    />
                  ))}
                </Section>
              )}

              <Section title={`Your ${words.courses}`}>
                {active.length ? (
                  active.map((g) => (
                    <ListRow
                      key={g.id}
                      icon={g.my_role === 'lecturer' ? 'easel-outline' : 'school-outline'}
                      title={`${g.code} · ${g.title}`}
                      meta={[g.my_role === 'lecturer' ? 'You teach this' : g.lecturer_name, `${g.members} ${g.members === 1 ? 'member' : 'members'}`]
                        .filter(Boolean)
                        .join(' · ')}
                      onPress={() => router.push(groupHref(g.id))}
                    />
                  ))
                ) : (
                  <StateView kind="empty" icon="school-outline" title={`No ${words.courses} yet`} body={`Find your ${words.course} by its code, or enter the invite code your ${words.teacher} gave you.`} />
                )}
              </Section>

              {waiting.length > 0 && (
                <Section title={`Waiting for the ${words.teacher}`}>
                  {waiting.map((g) => (
                    <ListRow
                      key={g.id}
                      icon="time-outline"
                      title={`${g.code} · ${g.title}`}
                      meta="Request sent"
                      trailing={<Button label="Cancel" size="sm" variant="secondary" disabled={!isOnline} onPress={() => confirmLeave(g)} />}
                    />
                  ))}
                </Section>
              )}
            </>
          )}
        </>
      )}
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
  section: { gap: space[2] },
  loading: { marginVertical: space[6] },
}));
