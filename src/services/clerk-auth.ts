import { ApiError } from '@/services/api-client';
import { reportError } from '@/services/monitoring';
import type * as ClerkModule from '@clerk/expo';
import type * as WebBrowserModule from 'expo-web-browser';

/**
 * Clerk runs the Google and Apple sign-in pages. We only need one thing from it:
 * a short-lived session token that proves who signed in. The Zuri API swaps that
 * for a normal Zuri session (POST /auth/social, provider "clerk"), and the app
 * carries on exactly as after an email sign-in.
 *
 * So nothing is kept: Clerk's own session lives in memory for one sign-in and is
 * ended straight after the token is read.
 *
 * EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY (public, set in eas.json) turns it on.
 */
const PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY ?? '';

/** Must be on the allowed redirect URLs of the Clerk instance, and match src/app/sso-callback.tsx. */
export const CLERK_REDIRECT_URL = 'leximobile://sso-callback';

export function isClerkEnabled(): boolean {
  return !!PUBLISHABLE_KEY;
}

const NAMES = { google: 'Google', apple: 'Apple' } as const;

const unavailable = (provider: 'google' | 'apple') =>
  new ApiError('server', `${NAMES[provider]} sign-in isn’t available right now. You can continue with your email instead.`);

function report(provider: string, reason: string) {
  const err = new Error(`Clerk sign-in failed: ${provider}: ${reason}`);
  err.name = 'ClerkSignInError';
  reportError(err);
}

/** Clerk's error code, never its message (it can name the person's email). */
function codeOf(e: unknown): string {
  const err = e as { errors?: { code?: string }[]; code?: string; name?: string } | null;
  return err?.errors?.[0]?.code ?? err?.code ?? err?.name ?? 'unknown';
}

async function loadClerk() {
  // Loaded only when someone taps the button: it is large, and most launches don't need it.
  /* eslint-disable @typescript-eslint/no-require-imports */
  const { getClerkInstance } = require('@clerk/expo') as typeof ClerkModule;
  /* eslint-enable @typescript-eslint/no-require-imports */
  const clerk = getClerkInstance({ publishableKey: PUBLISHABLE_KEY });
  if (!clerk.loaded) await clerk.load({ standardBrowser: false });
  return clerk;
}

/** Opens Google's or Apple's page. Returns a Clerk session token, or null if the student closed it. */
export async function clerkToken(provider: 'google' | 'apple'): Promise<string | null> {
  let clerk: Awaited<ReturnType<typeof loadClerk>> | undefined;
  try {
    clerk = await loadClerk();
    // A sign-in that was interrupted half way (the app was closed) can leave a session behind.
    if (clerk.session) await clerk.signOut();
    const client = clerk.client;
    if (!client) throw new Error('no client');

    const { signIn, signUp } = client;
    await signIn.create({ strategy: `oauth_${provider}`, redirectUrl: CLERK_REDIRECT_URL });
    const page = signIn.firstFactorVerification.externalVerificationRedirectURL;
    if (!page) throw new Error('no sign-in page');

    /* eslint-disable @typescript-eslint/no-require-imports */
    const WebBrowser = require('expo-web-browser') as typeof WebBrowserModule;
    /* eslint-enable @typescript-eslint/no-require-imports */
    const result = await WebBrowser.openAuthSessionAsync(page.toString(), CLERK_REDIRECT_URL);
    if (result.type !== 'success') return null;

    const nonce = /[?&]rotating_token_nonce=([^&#]+)/.exec(result.url)?.[1];
    await signIn.reload(nonce ? { rotatingTokenNonce: decodeURIComponent(nonce) } : undefined);

    let sessionId = signIn.createdSessionId;
    if (signIn.firstFactorVerification.status === 'transferable') {
      // First time with this Google / Apple account: Clerk needs a user for it.
      const created = await signUp.create({ transfer: true });
      sessionId = created.createdSessionId;
    }
    if (!sessionId) {
      const error = signIn.firstFactorVerification.error?.code;
      // "Cancel" on Google's or Apple's own page comes back as a refusal.
      if (error === 'oauth_access_denied' || error === 'user_cancelled') return null;
      throw new Error(error ?? `no session (${signIn.status})`);
    }
    await clerk.setActive({ session: sessionId });
    const token = await clerk.session?.getToken({ skipCache: true });
    if (!token) throw new Error('no token');
    return token;
  } catch (e) {
    const code = codeOf(e);
    if (code === 'network_error' || e instanceof TypeError) {
      throw new ApiError('network', 'You’re offline or the connection dropped. Check your internet and try again.');
    }
    report(provider, code === 'Error' ? (e as Error).message : code);
    throw unavailable(provider);
  } finally {
    // The Zuri session takes over from here.
    if (clerk?.session) clerk.signOut().catch(() => {});
  }
}
