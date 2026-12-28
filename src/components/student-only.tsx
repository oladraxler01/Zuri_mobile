import React, { useEffect, useState } from 'react';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Layer, Statement } from '@/components/layers';
import { useNetwork } from '@/context/network-context';
import { useSession } from '@/context/session-context';
import { isLockedRole, lookUpStudentFirstRole } from '@/services/account-role';
import { Button, Text } from '@/theme';

/** How long to wait for the server before showing the page. A later answer still counts. */
const CHECK_MS = 4000;

/**
 * Whether the signed-in account can use Zuri while it's for students only
 * (FEATURES.studentOnlyLaunch):
 *   open      a student, signed out, or the switch is off
 *   checking  last used as a lecturer, school or parent; asking if they're also a student
 *   locked    show the page
 * Someone who is also a student goes to the student app. That is saved on this phone
 * only; nobody's role changes on the server.
 */
export function useStudentOnlyCheck(): 'open' | 'checking' | 'locked' {
  const { user, role, hydrated, setRole } = useSession();
  const { isOnline } = useNetwork();
  const [checked, setChecked] = useState('');
  const locked = isLockedRole(role);
  const userId = user?.id;
  const key = `${userId ?? ''}:${role}`;

  useEffect(() => {
    if (!hydrated || !locked || !user || !isOnline) return;
    let current = true;
    const done = () => current && setChecked(key);
    const timer = setTimeout(done, CHECK_MS);
    lookUpStudentFirstRole(user, null).then((found) => {
      if (current && found === 'student') setRole('student');
      else done();
    }, done);
    return () => {
      current = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, locked, key, isOnline]);

  if (!locked) return 'open';
  return userId && isOnline && checked !== key ? 'checking' : 'locked';
}

/** Shown in place of every screen for an account that isn't a student's. */
export function StudentOnlyScreen({ checking }: { checking?: boolean }) {
  const { signOut } = useSession();
  const leave = () => {
    signOut();
    router.replace('/onboarding/welcome' as Href);
  };
  if (checking) {
    return (
      <Layer focus>
        <Text color="text-muted" accessibilityLabel="Opening Zuri">
          Opening Zuri…
        </Text>
      </Layer>
    );
  }
  return (
    <Layer focus footer={<Button label="Sign out" onPress={leave} block />}>
      <Statement>Zuri is for students right now</Statement>
      <Text color="text-muted">Your account and everything in it are safe. You’ll be able to use Zuri here when your profile opens.</Text>
    </Layer>
  );
}
