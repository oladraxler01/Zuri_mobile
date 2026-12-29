import React, { useCallback, useEffect, useState } from 'react';
import { Redirect, router, type Href } from 'expo-router';
import { Layer, Statement, TextLink } from '@/components/layers';
import { useSession } from '@/context/session-context';
import { useAfterSignIn } from '@/hooks/use-after-sign-in';
import { Button, Text } from '@/theme';

/**
 * Signed in, but this phone doesn't know which app to open yet: the check after sign-in
 * couldn't reach the server, or the app was closed part-way through signing up.
 */
export default function OpeningScreen() {
  const { user, signOut } = useSession();
  const afterSignIn = useAfterSignIn();
  const [failed, setFailed] = useState(false);

  const open = useCallback(async () => {
    if (!user) return;
    setFailed(false);
    // It goes on behind this: a slow answer still opens Zuri.
    const slow = setTimeout(() => setFailed(true), 15_000);
    const opened = await afterSignIn(user, { freshStart: false }).catch(() => false);
    clearTimeout(slow);
    setFailed(!opened);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);
  useEffect(() => {
    open();
  }, [open]);

  if (!user) return <Redirect href={'/onboarding' as Href} />;
  if (!failed) {
    return (
      <Layer focus>
        <Text color="text-muted">Opening Zuri…</Text>
      </Layer>
    );
  }
  return (
    <Layer
      focus
      footer={
        <>
          <Button label="Try again" onPress={open} block />
          <TextLink
            center
            label="Sign out"
            onPress={() => {
              signOut();
              router.replace('/onboarding/welcome' as Href);
            }}
          />
        </>
      }
    >
      <Statement>Couldn’t reach Zuri</Statement>
      <Text color="text-muted">Check your connection and try again. Your account is safe.</Text>
    </Layer>
  );
}
