import React, { useEffect, useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Statement, TextLink } from '@/components/layers';
import { useNetwork } from '@/context/network-context';
import { useSchoolWords } from '@/context/school-words-context';
import { useSession } from '@/context/session-context';
import { acceptInvite, personLabel, previewInvite, rememberInviteLink, type InvitePreviewDTO } from '@/services/people-api';
import { Button, Text } from '@/theme';
import { reword } from '@/utils/school-words';

/** An invite code or link (https://app.zurilearn.com/i/CODE or leximobile://i/CODE): who it's from, and yes or no. */
export default function InviteScreen() {
  const words = useSchoolWords();
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const [invite, setInvite] = useState<InvitePreviewDTO | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ words: string; href: string } | null>(null);
  const leave = () => leaveLayer('/(tabs)');

  useEffect(() => {
    if (!user || !isOnline || !code) return;
    let live = true;
    previewInvite(String(code))
      .then((i) => live && setInvite(i))
      .catch((e) => live && setError(e instanceof Error ? e.message : 'This code doesn’t work.'));
    return () => {
      live = false;
    };
  }, [user, isOnline, code]);

  const accept = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await acceptInvite(String(code));
      setDone(r.kind === 'course' ? { words: `You’ve joined ${r.group.code}`, href: '/groups' } : { words: `You’re connected with ${personLabel(r)}`, href: '/people' });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t use this code.');
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    await rememberInviteLink(String(code));
    router.push('/onboarding/welcome' as Href);
  };

  if (done) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={<Button label="Continue" onPress={() => router.replace(done.href as Href)} block />}>
        <Mark icon="checkmark" />
        <Statement>{done.words}</Statement>
      </Layer>
    );
  }
  if (!user || !isOnline || error || !invite) {
    const title = !user ? 'You’re invited to Zuri' : !isOnline ? 'You’re offline' : error ? 'That code didn’t work' : 'Opening your invite…';
    const body = !user ? 'Sign up or sign in, and it opens by itself.' : !isOnline ? 'Invites need a connection.' : reword(error, words);
    return (
      <Layer focus leave="close" onLeave={leave} footer={!user ? <Button label="Continue" onPress={start} block /> : error ? <Button label="OK" onPress={leave} block /> : undefined}>
        <Statement>{title}</Statement>
        {!!body && <Text color="text-muted">{body}</Text>}
      </Layer>
    );
  }
  const course = invite.kind === 'course' ? invite.group : null;
  return (
    <Layer
      focus
      leave="close"
      onLeave={leave}
      footer={
        <>
          <Button label={course ? 'Join' : 'Accept'} onPress={accept} loading={busy} block />
          <TextLink center tone="text-muted" label="No thanks" onPress={leave} />
        </>
      }
    >
      <Statement>{course ? `Join ${course.code}?` : `${invite.from ? personLabel(invite.from) : 'Someone'} wants to study with you`}</Statement>
      <Text color="text-muted">
        {course
          ? [course.title, course.lecturer_name, `${course.members} ${course.members === 1 ? 'member' : 'members'}`].filter(Boolean).join(' · ')
          : 'You can send each other notes, quizzes and files.'}
      </Text>
    </Layer>
  );
}
