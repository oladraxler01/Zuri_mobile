import React, { useCallback, useEffect, useRef, useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ReportSheet } from '@/components/bubbles/report-sheet';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { useNetwork } from '@/context/network-context';
import { useSession } from '@/context/session-context';
import { EMPTY_BUBBLE, joinClass, openLink, previewClass, rememberClassLink, reportBubble, whatsInside, type ClassPreview, type OpenedLink } from '@/services/class-pack-api';
import { getNotificationPermission } from '@/services/notifications';
import { Button, Text } from '@/theme';

/** A bubble's link (https://app.zurilearn.com/c/CODE): whose it is, what's inside, and one button that adds it. */
export default function BubbleLinkScreen() {
  // `add`: they asked for it before signing up, so it goes in by itself.
  const { code: raw = '', add: asked } = useLocalSearchParams<{ code: string; add?: string }>();
  const code = String(raw);
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const { syncFromServer } = useAcademic();
  const [pack, setPack] = useState<ClassPreview | OpenedLink | null>(null);
  const [skip, setSkip] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [quiet, setQuiet] = useState(false);
  const [reporting, setReporting] = useState(false);
  const leave = () => leaveLayer('/');
  const signedIn = !!user;

  const load = useCallback(() => {
    if (!isOnline || !code) return;
    setError('');
    (signedIn ? openLink(code) : previewClass(code)).then(setPack).catch((e) => setError(e instanceof Error ? e.message : 'This link didn’t open.'));
  }, [isOnline, code, signedIn]);
  useEffect(load, [load]);
  const see = (id: string) => router.replace({ pathname: '/class/[id]', params: { id } } as unknown as Href);

  const add = async () => {
    if (!signedIn) {
      await rememberClassLink(code);
      router.push('/onboarding/welcome' as Href);
      return;
    }
    setBusy(true);
    setError('');
    try {
      const mine = await joinClass(code, skip);
      await syncFromServer().catch(() => {}); // the phone catches up by itself later
      setDone(mine.id);
      getNotificationPermission().then((p) => setQuiet(p === 'undetermined' || p === 'denied'));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const byItself = useRef(asked === '1');
  useEffect(() => {
    if (!byItself.current || !signedIn || !pack || !('joined' in pack)) return;
    byItself.current = false;
    if (!pack.joined) add();
  });

  if (!pack) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={error ? <Button label="Try again" onPress={load} block /> : undefined}>
        <Statement>{!isOnline ? 'You’re offline' : error ? 'That link didn’t open' : 'Opening…'}</Statement>
        {(!isOnline || !!error) && <Text color="text-muted">{isOnline ? error : 'This link needs a connection.'}</Text>}
      </Layer>
    );
  }
  const kept = pack.courses.filter((c) => !skip.includes(c.id));
  const inside = whatsInside({ courses: kept, files: pack.files });
  if (done) {
    return (
      <Layer
        focus
        leave="close"
        onLeave={leave}
        footer={
          <>
            <Button label="See it" onPress={() => see(done)} block />
            <TextLink center label="Go to Home" onPress={leave} />
          </>
        }
      >
        <Mark icon="checkmark" />
        <Statement>{inside ? `Added: ${inside}` : 'Added'}</Statement>
        <Text color="text-muted">When something new comes, your phone tells you. You don’t need this link again.</Text>
        {quiet && <Row icon="notifications-outline" title="Turn on notifications" hint="They’re off, so you wouldn’t hear about new things" onPress={() => router.push('/permissions/notifications' as Href)} />}
      </Layer>
    );
  }
  const had = 'joined' in pack && pack.joined ? pack.id : null;
  const many = pack.courses.length > 1;
  return (
    <>
      <Layer
        leave="close"
        onLeave={leave}
        label={pack.school}
        title={pack.name}
        footer={<Button label={had ? 'See it' : signedIn ? 'Add this bubble' : 'Sign up to add it'} onPress={had ? () => see(had) : add} loading={busy} block />}
      >
        <Text color="text-muted">{`Made by ${pack.owner}`}</Text>
        <Text>{inside || EMPTY_BUBBLE}</Text>
        {had ? (
          <Text color="text-muted">You already have this one. New things come to you by themselves.</Text>
        ) : (
          !!inside && <Text color="text-muted">{`Added to what you already have. Nothing of yours is replaced.${many && signedIn ? ' Tap a course you don’t take to leave it out.' : ''}`}</Text>
        )}
        <Rows>
          {pack.courses.map((c) => {
            const on = !skip.includes(c.id);
            const choose = many && signedIn && !had;
            return (
              <Row
                key={c.id}
                icon={!choose ? 'book-outline' : on ? 'checkbox-outline' : 'square-outline'}
                title={c.code ?? c.title}
                hint={c.code && c.title !== c.code ? c.title : undefined}
                trailing={choose ? <Text variant="footnote" color="text-muted">{on ? 'On' : 'Left out'}</Text> : undefined}
                accessibilityLabel={choose ? `${c.code ?? c.title}, ${on ? 'on' : 'left out'}` : undefined}
                onPress={choose ? () => setSkip((s) => (on ? [...s, c.id] : s.filter((x) => x !== c.id))) : undefined}
              />
            );
          })}
        </Rows>
        {!!error && <Text color="danger">{error}</Text>}
        {signedIn && !(pack && 'owner_id' in pack && pack.owner_id === user.id) && <TextLink tone="text-muted" label="Report this bubble" onPress={() => setReporting(true)} />}
      </Layer>
      <ReportSheet visible={reporting} title="Report this bubble" onClose={() => setReporting(false)} send={(why) => reportBubble(code, why)} />
    </>
  );
}
