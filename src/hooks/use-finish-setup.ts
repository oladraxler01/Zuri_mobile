import { router, type Href } from 'expo-router';
import { useSession } from '@/context/session-context';

/** Steps shown along the top of set-up. */
export const SETUP_STEPS = 5;

/**
 * Set-up is over: record it straight away (so closing the app now doesn't start it
 * again), then ask for the microphone and reminders, then "You're ready".
 */
export function useFinishSetup() {
  const { completeOnboarding } = useSession();
  return () => {
    completeOnboarding('student');
    router.replace({ pathname: '/permissions/microphone', params: { next: '/permissions/notifications?next=/onboarding/complete' } } as unknown as Href);
  };
}
