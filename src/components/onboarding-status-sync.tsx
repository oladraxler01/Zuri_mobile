import { useEffect, useRef } from 'react';
import { router } from 'expo-router';
import { useSession, ROLE_HOME } from '@/context/session-context';
import { useNetwork } from '@/context/network-context';
import { flushOnboarding, onboardingAtStart } from '@/services/onboarding-sync';

/**
 * Keeps "onboarding finished" in step with the server (services/onboarding-sync.ts).
 * At app start with a signed-in account: opens the app straight away when the
 * server says onboarding finished elsewhere, or heals an account set up before
 * the server kept this. Retries a pending save when back online.
 */
export function OnboardingStatusSync() {
  const { user, role, setRole } = useSession();
  const { isOnline } = useNetwork();
  const checked = useRef(false);
  const latest = useRef({ userId: user?.id, role });
  useEffect(() => {
    latest.current = { userId: user?.id, role };
  }, [user?.id, role]);

  // Once per app start, for the account that was already signed in.
  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    if (!user) return;
    const startedAs = user.id;
    onboardingAtStart(role)
      .then((open) => {
        // Still the same account, and nothing chose a role meanwhile.
        if (!open || latest.current.userId !== startedAs || latest.current.role) return;
        setRole(open);
        router.replace(ROLE_HOME[open]);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const userId = user?.id;
  useEffect(() => {
    if (userId && isOnline) flushOnboarding();
  }, [userId, isOnline]);

  return null;
}
