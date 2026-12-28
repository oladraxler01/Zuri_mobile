import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Share } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams, type Href } from 'expo-router';
import { askFirst } from '@/services/ask-first';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { BottomSheet, Button, Text, TextField } from '@/theme';
import { PersonSheet } from '@/components/sharing/person-sheet';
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

/** Who's in a course group. The lecturer also approves requests and invites people. */
export default function MembersScreen() {
  const words = useSchoolWords();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { isOnline } = useNetwork();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [who, setWho] = useState('');
  const [inviteMsg, setInviteMsg] = useState('');
  const [inviting, setInviting] = useState(false);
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
      askFirst('That didn’t work', e instanceof Error ? reword(e.message, words) : 'Please try again.');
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
      askFirst('Couldn’t make a code', e instanceof Error ? reword(e.message, words) : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const confirmRemove = (m: MemberDTO) =>
    askFirst(`Remove ${personLabel(m)}?`, 'They’ll stop seeing what the class shares.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => act(m.user_id, () => removeMember(id, m.user_id)),
      },
    ]);

  const confirmLeave = () =>
    course &&
    askFirst(`Leave ${course.code}?`, 'You’ll stop seeing what the class shares.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => act('leave', () => groupAction(id, 'leave')).then(() => router.dismissTo('/groups' as Href)),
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

  const leaveTo = `/groups/${id}`;
  const personRow = (x: MemberDTO, hint: string, onPress?: () => void) => (
    <Row key={x.user_id} icon={x.role === 'lecturer' ? 'easel-outline' : 'person-outline'} title={personLabel(x)} hint={hint} onPress={isOnline ? onPress : undefined} />
  );
  const answer = (x: MemberDTO) =>
    askFirst(`Let ${personLabel(x)} in?`, 'They’ll see what the class shares.', [
      { text: 'Let them in', onPress: () => act(x.user_id, () => decideMember(id, x.user_id, true)) },
      { text: 'Decline', style: 'destructive', onPress: () => act(x.user_id, () => decideMember(id, x.user_id, false)) },
      { text: 'Later', style: 'cancel' },
    ]);
  const uninvite = (x: MemberDTO) =>
    askFirst(`Cancel ${personLabel(x)}’s invite?`, undefined, [
      { text: 'Keep', style: 'cancel' },
      { text: 'Cancel invite', style: 'destructive', onPress: () => act(x.user_id, () => removeMember(id, x.user_id)) },
    ]);

  return (
    <>
      <Layer
        leave="back"
        leaveTo={leaveTo}
        label={course?.code}
        title="Members"
        onRefresh={load}
        footer={lecturer && isOnline ? <Button label="Invite students" onPress={() => setInviting(true)} block /> : undefined}
      >
        {!isOnline && <Text color="text-muted">You’re offline. This is the last saved list.</Text>}
        {!!error && (
          <>
            <Text color="danger">{reword(error, words)}</Text>
            <TextLink label="Try again" onPress={load} />
          </>
        )}
        {!data && !error && <Text color="text-muted">Loading…</Text>}
        <Rows>
          {lecturer && requests.map((x) => personRow(x, 'Asking to join', () => answer(x)))}
          {active.map((x) =>
            personRow(
              x,
              [x.role === 'lecturer' ? capital(words.teacher) : x.username ? `@${x.username}` : STATUS_WORD[x.status], blocked.includes(x.user_id) && 'Blocked'].filter(Boolean).join(' · '),
              x.user_id !== currentUser()?.id ? () => setManaging(x) : undefined,
            ),
          )}
          {lecturer && invited.map((x) => personRow(x, 'Invited', () => uninvite(x)))}
        </Rows>
        {data && !lecturer && isOnline && <TextLink tone="danger" label={busy === 'leave' ? 'Leaving…' : 'Leave this group'} onPress={confirmLeave} />}
      </Layer>
      <PersonSheet
        target={target}
        onClose={() => setManaging(null)}
        onChanged={load}
        extra={lecturer && managing ? { label: `Remove from ${words.course}`, onPress: () => confirmRemove(managing) } : undefined}
      />
      <BottomSheet
        visible={inviting}
        onDismiss={() => setInviting(false)}
        title="Invite students"
        primary={{ label: 'Send invites', loading: busy === 'invite', disabled: !who.trim(), onPress: sendInvites }}
        secondary={{ label: 'Share a join code', loading: busy === 'code', onPress: shareCode }}
      >
        <TextField
          label="Usernames or emails"
          value={who}
          onChangeText={setWho}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder={`@ada, ${words.emailExample}`}
          help={inviteMsg || 'Separate several with commas.'}
          multiline
        />
      </BottomSheet>
    </>
  );
}
