import { useCallback } from 'react';
import { router, useFocusEffect, type Href } from 'expo-router';
import { isRecordingBusy } from '@/services/recording/busy';
import { shouldOffer } from '@/services/notification-offer';

const SCREEN = '/permissions/notifications';

/** Go on to `next`, offering notifications first: a class or deadline was just added. */
export function useOfferReminders() {
  return async (next: Href) => {
    const offer = await shouldOffer(true).catch(() => false);
    router.replace(offer ? ({ pathname: SCREEN, params: { next } } as unknown as Href) : next);
  };
}

/** On Home, for students who never add a class or deadline. Waits a moment, so it never lands on a tap. */
export function useHomeOffer(ready: boolean, useful: boolean) {
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      let here = true;
      const timer = setTimeout(async () => {
        const offer = !isRecordingBusy() && (await shouldOffer(useful).catch(() => false));
        if (offer && here) router.push(SCREEN as Href);
      }, 1500);
      return () => {
        here = false;
        clearTimeout(timer);
      };
    }, [ready, useful]),
  );
}
