import { router } from 'expo-router';
import type { Href } from 'expo-router';
import type { AuthUser } from '@/services/api-client';
import { destinationAfterSignIn } from '@/services/account-role';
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
    if (opts.isNewUser) {
      router.replace('/onboarding/institution' as Href);
      return;
    }
    const dest = await destinationAfterSignIn(user, {
      freshStart: opts.freshStart,
      lecturerSetUp: lecturer.profile.onboarded,
      currentRole: role,
    });
    if (dest.role) setRole(dest.role);
    router.replace(dest.href);
  };
}
