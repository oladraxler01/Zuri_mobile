import React, { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import type { Href } from 'expo-router';
import { askFirst } from '@/services/ask-first';
import { Layer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { BottomSheet, Button, Text, TextField } from '@/theme';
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
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const [groups, setGroups] = useState<GroupCardDTO[] | null>(null);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [found, setFound] = useState<GroupCardDTO[] | null>(null);
  const [findMsg, setFindMsg] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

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
      setJoining(false);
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
        askFirst('Request sent', `${g.code}’s ${words.teacher} will approve you. You’ll get a notification.`);
      }
    } catch (e) {
      askFirst('That didn’t work', e instanceof Error ? reword(e.message, words) : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const confirmLeave = (g: GroupCardDTO) =>
    askFirst(`Leave ${g.code}?`, 'You’ll stop seeing what the class shares.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Leave', style: 'destructive', onPress: () => act(g, 'leave') },
    ]);

  const mine = groups ?? [];
  const active = mine.filter((g) => g.my_status === 'active');
  const invited = mine.filter((g) => g.my_status === 'invited');
  const waiting = mine.filter((g) => g.my_status === 'requested');

  const leaveTo = '/you/others';
  const none = !active.length && !invited.length && !waiting.length;
  const name = (g: GroupCardDTO) => g.title || g.code;
  const openJoin = () => {
    setCode('');
    setFound(null);
    setFindMsg('');
    setJoining(true);
  };
  const ask = (g: GroupCardDTO) =>
    askFirst(`Join ${g.code}?`, [g.title, g.lecturer_name].filter(Boolean).join(' · '), [
      { text: 'Not now', style: 'cancel' },
      { text: 'Join', onPress: () => act(g, 'accept') },
    ]);

  const sheet = (
    <BottomSheet
      visible={joining}
      onDismiss={() => setJoining(false)}
      title="Join a group"
      primary={{ label: 'Find it', loading: busy === 'find', disabled: !code.trim(), onPress: search }}
    >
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
        error={findMsg || undefined}
        returnKeyType="search"
        onSubmitEditing={search}
      />
      {!!found?.length && (
        <Rows>
          {found.map((g) => {
            const status = g.my_status;
            const verb = status === 'active' ? 'Joined' : status === 'requested' ? 'Request sent' : status === 'invited' ? 'Tap to join' : 'Tap to ask to join';
            const press = status === 'active' || status === 'requested' ? undefined : () => act(g, status === 'invited' ? 'accept' : 'join').then(() => setJoining(false));
            return <Row key={g.id} icon="school-outline" title={`${g.code} · ${g.title}`} hint={busy === g.id ? 'One moment…' : [g.lecturer_name, verb].filter(Boolean).join(' · ')} onPress={press} />;
          })}
        </Rows>
      )}
    </BottomSheet>
  );

  if (!user || (groups !== null && none)) {
    return (
      <>
        <Layer focus leave="back" leaveTo={leaveTo} footer={user ? <Button label="Join with a code" disabled={!isOnline} onPress={openJoin} block /> : undefined}>
          <Statement>{user ? `Join your ${words.course} group` : 'Sign in first'}</Statement>
          <Text color="text-muted">{`You’ll get posts from your ${words.teacher} and classmates.`}</Text>
        </Layer>
        {sheet}
      </>
    );
  }
  return (
    <>
      <Layer leave="back" leaveTo={leaveTo} title={`${capital(words.course)} groups`} actions={isOnline ? [{ icon: 'add', label: 'Join a group', onPress: openJoin }] : undefined} onRefresh={load}>
        {!isOnline && <Text color="text-muted">You’re offline. This is your last saved list.</Text>}
        {!!error && (
          <>
            <Text color="danger">{reword(error, words)}</Text>
            <TextLink label="Try again" onPress={load} />
          </>
        )}
        {groups === null && !error && <Text color="text-muted">Loading…</Text>}
        <Rows>
          {invited.map((g) => (
            <Row key={g.id} icon="mail-outline" title={name(g)} hint="You’re invited" hintTone="success" onPress={isOnline ? () => ask(g) : undefined} />
          ))}
          {active.map((g) => (
            <Row key={g.id} icon="school-outline" title={name(g)} hint={g.code} onPress={() => router.push(groupHref(g.id))} />
          ))}
          {waiting.map((g) => (
            <Row key={g.id} icon="time-outline" title={name(g)} hint={`Waiting for your ${words.teacher}`} onPress={isOnline ? () => confirmLeave(g) : undefined} />
          ))}
        </Rows>
      </Layer>
      {sheet}
    </>
  );
}
