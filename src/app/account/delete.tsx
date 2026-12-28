import React, { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { askFirst } from '@/services/ask-first';
import { PasswordField } from '@/components/auth/password-field';
import { Layer, leaveLayer, Mark, Statement, TextLink } from '@/components/layers';
import { Button, Text } from '@/theme';
import { DELETE_ACCOUNT_URL } from '@/constants/legal';
import { deleteAccount, type DeleteProof } from '@/services/auth-api';
import {
  isAppleSignInAvailable,
  isGoogleSignInAvailable,
  socialProof,
  type SocialProvider,
} from '@/services/social-auth';
import { useSession } from '@/context/session-context';
import { resetAllData } from '@/utils/reset';
import { getSubscription } from '@/services/billing-api';
import { openStoreSubscriptions, storePlatform } from '@/services/store-billing';

/**
 * Settings → Account → Delete account (DELETE /users/me).
 * Required by Google Play and the App Store: deletes the account and all its
 * data on the server, not just on this phone.
 */
export default function DeleteAccountScreen() {
  const { user, signOut } = useSession();
  const [password, setPassword] = useState('');
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Accounts made with Google / Apple may have no password: confirm with them instead.
  const noPassword = user?.has_password === false;
  const [apple, setApple] = useState(false);
  const google = isGoogleSignInAvailable();
  useEffect(() => {
    if (noPassword) isAppleSignInAvailable().then(setApple);
  }, [noPassword]);

  // App Store / Google Play subscriptions keep charging until the student cancels them in the store.
  const [storeSub, setStoreSub] = useState<'apple' | 'google' | null>(null);
  useEffect(() => {
    getSubscription()
      .then((s) => {
        const src = s.plan === 'paid' ? s.subscription && (s.subscription as { source?: string }).source || s.source : null;
        if (src === 'apple' || src === 'google') setStoreSub(src);
      })
      .catch(() => {});
  }, []);
  const storeName = storeSub === 'apple' ? 'the App Store' : 'Google Play';
  const canOpenStore = !!storeSub && storePlatform() === (storeSub === 'apple' ? 'ios' : 'android');

  const finish = async (proof: DeleteProof) => {
    await deleteAccount(proof);
    await resetAllData();
    signOut();
    router.replace('/onboarding/welcome' as Href);
    askFirst('Account deleted', 'Your account is closed, and all your data will be permanently deleted within 24 hours.');
  };

  const remove = async () => {
    if (busy) return;
    if (!password) return setError('Enter your password.');
    setError('');
    setBusy(true);
    try {
      await finish({ password });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We couldn’t delete your account. Please try again.');
      setBusy(false);
    }
  };

  const removeWith = async (provider: SocialProvider) => {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const proof = await socialProof(provider);
      if (!proof) {
        setBusy(false);
        return;
      }
      await finish(proof);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We couldn’t delete your account. Please try again.');
      setBusy(false);
    }
  };

  const leave = () => leaveLayer('/settings/account');
  const otherWays = <TextLink center label="Other ways to delete" onPress={() => Linking.openURL(DELETE_ACCOUNT_URL)} />;

  if (!user) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={otherWays}>
        <Statement>Sign in first</Statement>
        <Text color="text-muted">Then you can delete your account.</Text>
      </Layer>
    );
  }

  if (!sure) {
    return (
      <Layer
        focus
        leave="close"
        onLeave={leave}
        footer={
          <>
            <Button variant="danger" label="Continue" onPress={() => setSure(true)} block />
            <Button variant="secondary" label="Keep my account" onPress={leave} block />
          </>
        }
      >
        <Mark icon="alert-outline" tone="problem" />
        <Statement>Delete your account?</Statement>
        <Text color="text-muted">Everything goes within 24 hours, on every device: lectures, recordings, notes, chats, files and progress. This can’t be undone.</Text>
        {storeSub && (
          <>
            <Text color="warning">
              Cancel Zuri Plus in {storeName} first. Deleting your account doesn’t stop those payments, and only you can.
            </Text>
            {canOpenStore && <TextLink label="Open my subscriptions" onPress={() => openStoreSubscriptions('zuri_plus_monthly').catch(() => {})} />}
          </>
        )}
      </Layer>
    );
  }

  return (
    <Layer
      leave="back"
      onLeave={() => setSure(false)}
      label={user.email}
      title={noPassword ? 'Confirm it’s you' : 'Enter your password'}
      footer={
        <>
          {noPassword ? (
            <>
              {google && <Button variant="danger" label="Confirm with Google and delete" loading={busy} onPress={() => removeWith('google')} block />}
              {apple && <Button variant="danger" label="Confirm with Apple and delete" loading={busy} onPress={() => removeWith('apple')} block />}
            </>
          ) : (
            <Button variant="danger" label="Delete my account" loading={busy} onPress={remove} block />
          )}
          {otherWays}
        </>
      }
    >
      {noPassword ? (
        <>
          <Text color="text-muted">
            {google || apple
              ? 'Sign in once more with the account you use for Zuri. That deletes it.'
              : 'This phone can’t confirm with Google or Apple. Set a password with “Forgot password?” on the sign-in screen, or use the link below.'}
          </Text>
          {!!error && <Text color="danger">{error}</Text>}
        </>
      ) : (
        <>
          <PasswordField value={password} onChangeText={setPassword} error={error || undefined} autoComplete="current-password" textContentType="password" onSubmitEditing={remove} />
          <TextLink label="Forgot password?" onPress={() => router.push({ pathname: '/onboarding/forgot-password', params: { email: user.email } } as Href)} />
        </>
      )}
    </Layer>
  );
}
