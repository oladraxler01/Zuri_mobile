import { router } from 'expo-router';
import type { Href } from 'expo-router';
import type { AuthUser } from '@/services/api-client';
import { FEATURES } from '@/constants/features';
import { destinationAfterSignIn } from '@/services/account-role';
import { flushOnboarding, healOnboarding } from '@/services/onboarding-sync';
import { useSession } from '@/context/session-context';
import { useLecturer } from '@/context/lecturer-context';

/**
 * Open the right app after a sign-in (email, verify code, Google or Apple).
 * Signing out and back in no longer asks for the university and role again.
 */
export function useAfterSignIn() {
  const { role, setRole } = useSession();
  const lecturer = useLecturer();

  return async (user: AuthUser, opts: { freshStart: boolean; isNewUser?: boolean }) => {
    // Students only: a new account can already be on a school's list, so it's looked up like any other.
    if (opts.isNewUser && !FEATURES.studentOnlyLaunch) {
      router.replace('/onboarding/institution' as Href);
      return;
    }
    const dest = await destinationAfterSignIn(user, {
      freshStart: opts.freshStart || !!opts.isNewUser,
      lecturerSetUp: lecturer.profile.onboarded,
      currentRole: role,
    });
    if (dest.role) setRole(dest.role);
    router.replace(dest.href);
    // An account set up on a phone before the server kept "onboarding finished": record it now.
    // Otherwise send any save that failed earlier. Neither blocks the sign-in.
    (dest.role ? healOnboarding(user, dest.role) : flushOnboarding()).catch(() => {});
  };
}
