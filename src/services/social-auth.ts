import { Platform } from 'react-native';
import type * as AppleAuthenticationModule from 'expo-apple-authentication';
import type * as CryptoModule from 'expo-crypto';
import type * as GoogleSignInModule from '@react-native-google-signin/google-signin';
import { ApiError, apiRequest, saveSession, type AuthUser } from '@/services/api-client';
import { clerkToken, isClerkEnabled } from '@/services/clerk-auth';
import { claimLocalData } from '@/utils/account-owner';
import { reportError } from '@/services/monitoring';

/**
 * Continue with Google / Apple.
 *
 * With EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY set, Clerk opens both (clerk-auth.ts) and the
 * server checks Clerk's token. Without it, the phone talks to them directly:
 *
 * Google's or Apple's own sheet gives us an ID token; the Zuri API checks it
 * against their public keys and signs the student in (docs/api/SOCIAL_SIGN_IN.md
 * in the backend repo):
 *
 *   POST /auth/social { provider, id_token, nonce?, authorization_code?, first_name?, last_name? }
 *     → the same tokens as /auth/login, plus is_new_user
 *
 * Google client IDs come from EAS environment variables:
 *   EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID   (the token's audience, required)
 *   EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID   (iOS)
 */
export type SocialProvider = 'google' | 'apple';

export type SocialSignInResult =
  | { status: 'signed-in'; user: AuthUser; isNewUser: boolean; freshStart: boolean }
  | { status: 'cancelled' };

/** What DELETE /users/me needs from a fresh Google / Apple sign-in. */
export interface SocialProof {
  provider: SocialProvider | 'clerk';
  id_token: string;
  nonce?: string;
}

interface ProviderCredential extends SocialProof {
  authorization_code?: string;
  first_name?: string;
  last_name?: string;
}

/*
 * The Google, Apple and crypto packages have native code. They are loaded only
 * when needed, and a build that doesn't contain them (an older APK receiving a
 * newer over-the-air update) just hides the buttons instead of crashing.
 */
function load<T>(get: () => T): T | null {
  try {
    return get();
  } catch {
    return null;
  }
}
/* eslint-disable @typescript-eslint/no-require-imports */
const nativeGoogle = () => load<typeof GoogleSignInModule>(() => require('@react-native-google-signin/google-signin'));
const nativeApple = () => load<typeof AppleAuthenticationModule>(() => require('expo-apple-authentication'));
const nativeCrypto = () => load<typeof CryptoModule>(() => require('expo-crypto'));
/* eslint-enable @typescript-eslint/no-require-imports */

const GOOGLE_WEB_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? '';
const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';

/** Google needs its client IDs in the build; without them the button is hidden. */
export function isGoogleSignInAvailable(): boolean {
  if (Platform.OS === 'web') return false;
  if (isClerkEnabled()) return true;
  if (!GOOGLE_WEB_CLIENT_ID) return false;
  if (Platform.OS === 'ios' && !GOOGLE_IOS_CLIENT_ID) return false;
  return nativeGoogle() !== null;
}

/** Through Clerk, Apple works on every phone; its own sheet exists on iPhone and iPad only. */
export async function isAppleSignInAvailable(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (isClerkEnabled()) return true;
  const apple = Platform.OS === 'ios' ? nativeApple() : null;
  if (!apple || !nativeCrypto()) return false;
  return apple.isAvailableAsync().catch(() => false);
}

let googleConfigured = false;
function configureGoogle(GoogleSignin: typeof GoogleSignInModule.GoogleSignin) {
  if (googleConfigured) return;
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID || undefined,
    scopes: ['email', 'profile'],
  });
  googleConfigured = true;
}

/**
 * What a student sees when Google can't sign them in for a reason they can't fix
 * (for example this build isn't registered with Google). No codes or jargon: the
 * details go to crash reporting for us, and email sign-in is always there.
 */
export const GOOGLE_UNAVAILABLE = 'Google sign-in isn’t available right now. You can continue with your email instead.';

/** Google's own code for "this app isn't set up for Google sign-in" (wrong SHA-1, package or client ID). */
const GOOGLE_DEVELOPER_ERROR = '10';

/** Sends a Google sign-in failure to crash reporting, never to the screen. */
export function reportGoogleFailure(reason: string, code?: string) {
  const err = new Error(`Google sign-in failed: ${reason}${code ? ` (code ${code})` : ''}`);
  err.name = 'GoogleSignInError';
  reportError(err);
}

/** null = the student closed the sheet (or Google reported it as closed). */
async function googleCredential(): Promise<ProviderCredential | null> {
  const google = isGoogleSignInAvailable() ? nativeGoogle() : null;
  if (!google) {
    throw new ApiError('server', 'Google sign-in isn’t set up in this version of the app. Update the app to use it.');
  }
  const { GoogleSignin, isErrorWithCode, isSuccessResponse, statusCodes } = google;
  configureGoogle(GoogleSignin);
  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    // Always show the account picker, so a shared phone can choose another account.
    await GoogleSignin.signOut().catch(() => {});
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return null;
    const idToken = res.data.idToken;
    if (!idToken) {
      reportGoogleFailure('no ID token');
      throw new ApiError('server', GOOGLE_UNAVAILABLE);
    }
    return { provider: 'google', id_token: idToken };
  } catch (e) {
    if (isErrorWithCode(e)) {
      if (e.code === statusCodes.SIGN_IN_CANCELLED || e.code === statusCodes.IN_PROGRESS) return null;
      if (e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
        throw new ApiError('server', 'Google sign-in needs Google Play services on this phone. You can continue with your email instead.');
      }
      reportGoogleFailure(e.code === GOOGLE_DEVELOPER_ERROR ? 'app not registered with Google' : 'Google error', e.code);
      throw new ApiError('server', GOOGLE_UNAVAILABLE);
    }
    if (e instanceof ApiError) throw e;
    reportGoogleFailure('unexpected error');
    throw new ApiError('server', GOOGLE_UNAVAILABLE);
  }
}

/** null = the student closed the sheet. */
async function appleCredential(): Promise<ProviderCredential | null> {
  const AppleAuthentication = Platform.OS === 'ios' ? nativeApple() : null;
  const Crypto = nativeCrypto();
  if (!AppleAuthentication || !Crypto) {
    throw new ApiError('server', 'Sign in with Apple isn’t available in this version of the app. Update the app to use it.');
  }
  // Apple is given the SHA-256 of the nonce; the server checks the raw one.
  const nonce = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  try {
    const cred = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: hashed,
    });
    if (!cred.identityToken) throw new ApiError('server', 'Apple didn’t confirm your account. Please try again.');
    return {
      provider: 'apple',
      id_token: cred.identityToken,
      nonce,
      authorization_code: cred.authorizationCode ?? undefined,
      // Apple shares the name the first time only, and only with the app.
      first_name: cred.fullName?.givenName ?? undefined,
      last_name: cred.fullName?.familyName ?? undefined,
    };
  } catch (e: any) {
    if (e?.code === 'ERR_REQUEST_CANCELED') return null;
    if (e instanceof ApiError) throw e;
    throw new ApiError('server', 'Apple sign-in didn’t work. Please try again.');
  }
}

async function clerkCredential(provider: SocialProvider): Promise<ProviderCredential | null> {
  const token = await clerkToken(provider);
  return token ? { provider: 'clerk', id_token: token } : null;
}

function credentialFor(provider: SocialProvider) {
  if (isClerkEnabled()) return clerkCredential(provider);
  return provider === 'google' ? googleCredential() : appleCredential();
}

/** Continue with Google / Apple: signs in, creating the account the first time. */
export async function socialSignIn(provider: SocialProvider): Promise<SocialSignInResult> {
  const cred = await credentialFor(provider);
  if (!cred) return { status: 'cancelled' };
  try {
    const json = await apiRequest<{ data: any }>('/auth/social', { method: 'POST', auth: false, body: cred, timeoutMs: 20000 });
    const user = await saveSession(json.data);
    const freshStart = await claimLocalData(user.id).catch(() => false);
    return { status: 'signed-in', user, isNewUser: !!json.data?.is_new_user, freshStart };
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      throw new ApiError('server', 'That sign-in didn’t work. If you deleted your account, it can’t be used again.', { status: 401 });
    }
    if (e instanceof ApiError && e.status === 503) {
      if (provider === 'google') reportGoogleFailure('server has no Google client IDs', '503');
      throw new ApiError('server', 'This sign-in option isn’t available right now. You can continue with your email instead.', { status: 503 });
    }
    if (e instanceof ApiError && e.kind === 'server' && e.status === 400) {
      throw new ApiError('server', String(e.body?.message ?? e.message), { status: 400 });
    }
    throw e;
  }
}

/** A fresh Google / Apple sign-in, to confirm deleting an account that has no password. */
export async function socialProof(provider: SocialProvider): Promise<SocialProof | null> {
  const cred = await credentialFor(provider);
  if (!cred) return null;
  return { provider: cred.provider, id_token: cred.id_token, nonce: cred.nonce };
}
