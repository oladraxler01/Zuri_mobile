import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Share, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Button, Card, Chip, ListGroup, ListRow, StateView, Text, TextField, makeStyles, useTheme } from '@/theme';
import { GroupFeed } from '@/components/sharing/group-feed';
import { PersonSheet } from '@/components/sharing/person-sheet';
import { ShareSheet } from '@/components/sharing/share-sheet';
import { ScreenShell } from '@/components/dashboard';
import { useNetwork } from '@/context/network-context';
import { loadJSON, saveJSON } from '@/utils/storage';
import { currentUser } from '@/services/api-client';
import { inviteMessage, listContacts, personLabel } from '@/services/people-api';
import {
  courseInviteLink,
  decideMember,
  getMembers,
  groupAction,
  inviteMembers,
  removeMember,
  STATUS_WORD,
  type GroupCardDTO,
  type MemberDTO,
} from '@/services/groups-api';
import { useSchoolWords } from '@/context/school-words-context';
import { capital, reword } from '@/utils/school-words';

type Data = { course: GroupCardDTO; members: MemberDTO[] };
const cacheKey = (id: string) => `zuri.groups.members.${id}.v1`;

/** One course group: who's in it. The lecturer also approves requests, invites people and shares the join code. */
export default function GroupScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { isOnline } = useNetwork();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [who, setWho] = useState('');
  const [inviteMsg, setInviteMsg] = useState('');
  const [tab, setTab] = useState<'feed' | 'members'>('feed');
  const [sharing, setSharing] = useState(false);
  const [managing, setManaging] = useState<MemberDTO | null>(null);
  const [blocked, setBlocked] = useState<string[]>([]);

  useEffect(() => {
    if (id) loadJSON<Data>(cacheKey(id)).then((d) => d && setData((x) => x ?? d));
  }, [id]);

  const load = useCallback(async () => {
    if (!id || !isOnline) return;
    setError('');
    try {
      const [d, contacts] = await Promise.all([getMembers(id), listContacts().catch(() => null)]);
      if (contacts) setBlocked(contacts.filter((c) => c.status === 'blocked').map((c) => c.user_id));
      setData(d);
      saveJSON(cacheKey(id), d);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Couldn’t load this ${words.course}.`);
    }
  }, [id, isOnline]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      await load();
    } catch (e) {
      Alert.alert('That didn’t work', e instanceof Error ? reword(e.message, words) : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const course = data?.course;
  const lecturer = course?.my_role === 'lecturer';

  const sendInvites = async () => {
    if (!who.trim()) return;
    setBusy('invite');
    setInviteMsg('');
    try {
      const r = await inviteMembers(id, who);
      const parts = [];
      if (r.invited.length) parts.push(`Invited ${r.invited.length}.`);
      if (r.not_found.length) parts.push(`Not on Zuri yet: ${r.not_found.join(', ')}. Share the join code with them.`);
      setInviteMsg(parts.join(' ') || 'Everyone is already in.');
      setWho('');
      await load();
    } catch (e) {
      setInviteMsg(e instanceof Error ? reword(e.message, words) : 'Couldn’t send invites.');
    } finally {
      setBusy(null);
    }
  };

  const shareCode = async () => {
    if (!course) return;
    setBusy('code');
    try {
      const inv = await courseInviteLink(id);
      await Share.share({
        message: inviteMessage(inv.code, 'course', course.code, words),
      });
    } catch (e) {
      Alert.alert('Couldn’t make a code', e instanceof Error ? reword(e.message, words) : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const confirmRemove = (m: MemberDTO) =>
    Alert.alert(`Remove ${personLabel(m)}?`, 'They’ll stop seeing what the class shares.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => act(m.user_id, () => removeMember(id, m.user_id)),
      },
    ]);

  const confirmLeave = () =>
    course &&
    Alert.alert(`Leave ${course.code}?`, 'You’ll stop seeing what the class shares.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => act('leave', () => groupAction(id, 'leave')).then(() => router.back()),
      },
    ]);

  const target = useMemo(
    () => (managing ? { person: managing, blocked: blocked.includes(managing.user_id), lecturer: managing.role === 'lecturer' } : null),
    [managing, blocked],
  );

  const members = data?.members ?? [];
  const requests = members.filter((m) => m.status === 'requested');
  const invited = members.filter((m) => m.status === 'invited');
  const active = members.filter((m) => m.status === 'active');

  return (
    <ScreenShell back eyebrow={course?.code ?? words.course.toUpperCase()} title={course?.title ?? `${capital(words.course)} group`} edges={['top', 'bottom']}>
      {!isOnline && <StateView kind="offline" body="You’re offline. This is the last saved member list; changes need a connection." />}
      {!!error && <StateView kind="error" body={reword(error, words)} actionLabel="Try again" onAction={load} />}

      {!data ? (
        !error && <ActivityIndicator color={colors.text} style={styles.loading} />
      ) : (
        <>
          <Text variant="callout" color="text-muted">
            {[course?.lecturer_name ? `Taught by ${course.lecturer_name}` : null, `${course?.members ?? 0} ${course?.members === 1 ? 'member' : 'members'}`]
              .filter(Boolean)
              .join(' · ')}
          </Text>

          <View style={styles.row} accessibilityRole="tablist">
            <Chip label="Feed" role="radio" selected={tab === 'feed'} onPress={() => setTab('feed')} />
            <Chip
              label={lecturer && requests.length ? `Members · ${requests.length} waiting` : 'Members'}
              role="radio"
              selected={tab === 'members'}
              onPress={() => setTab('members')}
            />
          </View>

          {tab === 'feed' && <GroupFeed courseId={id} lecturer={!!lecturer} onShare={() => setSharing(true)} />}

          {tab === 'members' && lecturer && isOnline && (
            <Card eyebrow="INVITE STUDENTS">
              <View style={styles.stack}>
                <TextField
                  label="Usernames or emails"
                  value={who}
                  onChangeText={setWho}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder={`@ada, ${words.emailExample}`}
                  help={inviteMsg || 'Separate several with commas. They get a notification to accept.'}
                  multiline
                />
                <Button label="Send invites" icon="mail-outline" onPress={sendInvites} loading={busy === 'invite'} disabled={!who.trim()} />
                <Button label="Share join code" icon="share-outline" variant="tonal" onPress={shareCode} loading={busy === 'code'} />
              </View>
            </Card>
          )}

          {tab === 'members' && lecturer && requests.length > 0 && (
            <Section title={`Asking to join (${requests.length})`}>
              {requests.map((m) => (
                <ListRow
                  key={m.user_id}
                  icon="person-add-outline"
                  title={personLabel(m)}
                  meta={m.username ? `@${m.username}` : undefined}
                  trailing={
                    <View style={styles.row}>
                      <Button
                        label="Approve"
                        size="sm"
                        disabled={!isOnline}
                        loading={busy === m.user_id}
                        onPress={() => act(m.user_id, () => decideMember(id, m.user_id, true))}
                      />
                      <Button
                        label="Decline"
                        size="sm"
                        variant="secondary"
                        disabled={!isOnline}
                        onPress={() => act(m.user_id, () => decideMember(id, m.user_id, false))}
                      />
                    </View>
                  }
                />
              ))}
            </Section>
          )}

          {tab === 'members' && (
            <Section title="Members">
              {active.map((m) => (
                <ListRow
                  key={m.user_id}
                  icon={m.role === 'lecturer' ? 'easel-outline' : 'person-outline'}
                  title={personLabel(m)}
                  meta={[m.role === 'lecturer' ? capital(words.teacher) : m.username ? `@${m.username}` : STATUS_WORD[m.status], blocked.includes(m.user_id) ? 'Blocked' : null]
                    .filter(Boolean)
                    .join(' · ')}
                  onPress={isOnline && m.user_id !== currentUser()?.id ? () => setManaging(m) : undefined}
                />
              ))}
            </Section>
          )}

          {tab === 'members' && lecturer && invited.length > 0 && (
            <Section title="Invited, not yet accepted">
              {invited.map((m) => (
                <ListRow
                  key={m.user_id}
                  icon="mail-outline"
                  title={personLabel(m)}
                  meta="Invited"
                  trailing={
                    <Button
                      label="Cancel"
                      size="sm"
                      variant="secondary"
                      disabled={!isOnline}
                      onPress={() => act(m.user_id, () => removeMember(id, m.user_id))}
                    />
                  }
                />
              ))}
            </Section>
          )}

          {tab === 'members' && !lecturer && isOnline && <Button label={`Leave ${words.course}`} variant="danger" onPress={confirmLeave} loading={busy === 'leave'} />}
        </>
      )}
      <PersonSheet
        target={target}
        onClose={() => setManaging(null)}
        onChanged={load}
        extra={lecturer && managing ? { label: `Remove from ${words.course}`, onPress: () => confirmRemove(managing) } : undefined}
      />
      <ShareSheet
        visible={sharing}
        onDismiss={() => setSharing(false)}
        courseId={id}
        onShared={(queued) => queued && Alert.alert('Saved to share', 'It’ll be shared when you’re back online.')}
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
  section: { gap: space[2] },
  loading: { marginVertical: space[6] },
}));
