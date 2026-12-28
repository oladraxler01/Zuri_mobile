import { router, type Href } from 'expo-router';
import { useAcademic } from '@/context/academic-context';
import { getNotificationPermission } from '@/services/notifications';

/**
 * Go on to `next`, asking about reminders first when there is now something to be reminded of
 * (a class, a deadline). Asked only while the phone has never answered and the student hasn't said "Not now".
 */
export function useOfferReminders() {
  const { state } = useAcademic();
  return async (next: Href) => {
    const ask = state.preferences.lectureReminders && (await getNotificationPermission().catch(() => 'unsupported')) === 'undetermined';
    router.replace(ask ? ({ pathname: '/permissions/notifications', params: { next } } as unknown as Href) : next);
  };
}
