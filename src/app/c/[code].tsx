import React, { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { useNetwork } from '@/context/network-context';
import { useSession } from '@/context/session-context';
import { joinClass, previewClass, rememberClassLink, whatsInside, type ClassPreview } from '@/services/class-pack-api';
import { Button, Text } from '@/theme';

/** A class link (https://app.zurilearn.com/c/CODE): what's inside, and one button that sets it all up. */
export default function ClassLinkScreen() {
  const { code = '' } = useLocalSearchParams<{ code: string }>();
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const { syncFromServer } = useAcademic();
  const [pack, setPack] = useState<ClassPreview | null>(null);
  const [skip, setSkip] = useState<string[]>([]);
  const [choosing, setChoosing] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const leave = () => leaveLayer('/');

  const load = useCallback(() => {
    if (!isOnline || !code) return;
    setError('');
    previewClass(String(code))
      .then(setPack)
      .catch((e) => setError(e instanceof Error ? e.message : 'This link didn’t open.'));
  }, [isOnline, code]);
  useEffect(load, [load]);

  const setUp = async () => {
    if (!user) {
      await rememberClassLink(String(code));
      router.push('/onboarding/welcome' as Href);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await joinClass(String(code), skip);
      await syncFromServer().catch(() => {}); // the phone catches up by itself later
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t work. Try again.');
    } finally {
      setBusy(false);
    }
  };

  if (!pack) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={error ? <Button label="Try again" onPress={load} block /> : undefined}>
        <Statement>{!isOnline ? 'You’re offline' : error ? 'That link didn’t open' : 'Opening your class…'}</Statement>
        {(!isOnline || !!error) && <Text color="text-muted">{isOnline ? error : 'Your class link needs a connection.'}</Text>}
      </Layer>
    );
  }
  if (done) {
    return (
      <Layer
        focus
        leave="close"
        onLeave={leave}
        footer={
          <>
            <Button label="Go to Home" onPress={leave} block />
            <TextLink center label="See your class" onPress={() => router.replace('/class' as Href)} />
          </>
        }
      >
        <Mark icon="checkmark" />
        <Statement>Your class is set up</Statement>
        <Text color="text-muted">When your course rep changes something, it changes here too.</Text>
      </Layer>
    );
  }
  const kept = pack.courses.filter((c) => !skip.includes(c.id));
  if (choosing) {
    return (
      <Layer leave="back" onLeave={() => setChoosing(false)} title="Your courses" footer={<Button label="Done" onPress={() => setChoosing(false)} disabled={!kept.length} block />}>
        <Text color="text-muted">Tap a course you don’t take to leave it out.</Text>
        <Rows>
          {pack.courses.map((c) => {
            const on = !skip.includes(c.id);
            return (
              <Row
                key={c.id}
                icon={on ? 'checkbox-outline' : 'square-outline'}
                title={c.code ?? c.title}
                hint={c.code ? c.title : undefined}
                trailing={<Text variant="footnote" color="text-muted">{on ? 'Added' : 'Left out'}</Text>}
                accessibilityLabel={`${c.code ?? c.title}, ${on ? 'added' : 'left out'}`}
                onPress={() => setSkip((s) => (on ? [...s, c.id] : s.filter((x) => x !== c.id)))}
              />
            );
          })}
        </Rows>
      </Layer>
    );
  }
  return (
    <Layer
      focus
      leave="close"
      onLeave={leave}
      label={pack.school}
      footer={
        <>
          <Button label={user ? 'Set up my class' : 'Sign up to set it up'} onPress={setUp} loading={busy} block />
          {user ? <TextLink center label="Choose courses" onPress={() => setChoosing(true)} /> : null}
        </>
      }
    >
      <Statement>{pack.name}</Statement>
      <Text>{whatsInside({ courses: kept, files: pack.files })}</Text>
      <Text color="text-muted">{user ? 'Added to what you already have. Nothing of yours is replaced.' : 'One tap adds it all once you’ve signed up.'}</Text>
      {!!error && <Text color="danger">{error}</Text>}
    </Layer>
  );
}
