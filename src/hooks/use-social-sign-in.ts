import { useEffect, useRef, useState } from 'react';
import { useAfterSignIn } from '@/hooks/use-after-sign-in';
import {
  isAppleSignInAvailable,
  isGoogleSignInAvailable,
  reportGoogleFailure,
  socialSignIn,
  type SocialProvider,
} from '@/services/social-auth';

/**
 * Google reports some refusals (e.g. a build it doesn't recognise) as if the
 * student closed the sheet. One close is normal; two in a row within this window
 * usually means it isn't working, so we point to email sign-in instead.
 */
const REPEATED_CANCEL_MS = 3 * 60 * 1000;
export const GOOGLE_TROUBLE_HINT = 'Having trouble with Google? You can continue with your email instead.';

/**
 * Continue with Google / Apple on the sign-in and sign-up screens.
 * New accounts (and phones that held someone else's data) go through setup;
 * returning students go straight home, like an email sign-in.
 */
export function useSocialSignIn(onError: (message: string) => void) {
  const afterSignIn = useAfterSignIn();
  const [google] = useState(isGoogleSignInAvailable);
  const [apple, setApple] = useState(false);
  const [busy, setBusy] = useState<SocialProvider | null>(null);
  const lastGoogleCancel = useRef(0);

  useEffect(() => {
    let alive = true;
    isAppleSignInAvailable().then((ok) => alive && setApple(ok));
    return () => {
      alive = false;
    };
  }, []);

  const signIn = async (provider: SocialProvider) => {
    if (busy) return;
    onError('');
    setBusy(provider);
    try {
      const result = await socialSignIn(provider);
      if (result.status === 'cancelled') {
        if (provider === 'google') {
          const now = Date.now();
          if (now - lastGoogleCancel.current < REPEATED_CANCEL_MS) {
            reportGoogleFailure('closed twice in a row');
            onError(GOOGLE_TROUBLE_HINT);
            lastGoogleCancel.current = 0;
          } else {
            lastGoogleCancel.current = now;
          }
        }
        return;
      }
      lastGoogleCancel.current = 0;
      await afterSignIn(result.user, { freshStart: result.freshStart, isNewUser: result.isNewUser });
    } catch (e) {
      onError(e instanceof Error ? e.message : 'That sign-in didn’t work. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  return { google, apple, any: google || apple, busy, signIn };
}
