import React, { useState } from 'react';

import { router, type Href } from 'expo-router';
import { askFirst } from '@/services/ask-first';
import { AgeAndTermsNote } from '@/components/age-and-terms-note';
import { PasswordField } from '@/components/auth/password-field';
import { SocialButtons } from '@/components/auth/social-buttons';
import { SocialWait } from '@/components/auth/social-wait';
import { Layer, leaveLayer } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { useSocialSignIn } from '@/hooks/use-social-sign-in';
import { EXISTING_ACCOUNT_MESSAGE, isExistingAccountError, MIN_PASSWORD_LENGTH, register, setPendingSignIn } from '@/services/auth-api';
import { Button, Text, TextField } from '@/theme';
import { startFreshForNewAccount } from '@/utils/account-owner';
import { isValidEmail } from '@/utils/validation';

/** Create an account: the email, then a password. The name is asked once the email is confirmed. */
export default function SignUpScreen() {
  const { setAcademicInfo } = useAcademic();
  const [step, setStep] = useState<'email' | 'password'>('email');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const social = useSocialSignIn(setError);
  const address = email.trim().toLowerCase();

  const signIn = (prefill?: string) =>
    router.replace((prefill ? { pathname: '/onboarding/sign-in', params: { email: prefill } } : '/onboarding/sign-in') as Href);

  const toPassword = () => {
    if (!isValidEmail(address)) return setError('Enter a valid email address.');
    setError('');
    setStep('password');
  };

  const create = async () => {
    if (busy) return;
    if (password.length < MIN_PASSWORD_LENGTH) return setError(`Your password needs at least ${MIN_PASSWORD_LENGTH} characters.`);
    setError('');
    setBusy(true);
    try {
      const user = await register(address, password);
      // A new account starts clean: nothing saved on this phone is theirs.
      await startFreshForNewAccount();
      setAcademicInfo({ email: address });
      setPendingSignIn({ email: address, password, userId: user.id });
      router.push({ pathname: '/onboarding/verify', params: { email: address, userId: user.id } } as unknown as Href);
    } catch (e) {
      if (isExistingAccountError(e)) {
        // BUG-02: never sign in to the existing account from Sign up; say it exists.
        // Sign in handles an account that was never verified (it resends the code).
        setError(EXISTING_ACCOUNT_MESSAGE);
        setStep('email');
        askFirst('You already have an account', EXISTING_ACCOUNT_MESSAGE, [
          { text: 'Not now', style: 'cancel' },
          { text: 'Sign in', onPress: () => signIn(address) },
        ]);
        return;
      }
      setError(e instanceof Error && e.message ? e.message : 'We couldn’t create your account. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const message = !!error && (
    <Text color="danger" accessibilityLiveRegion="polite">
      {error}
    </Text>
  );

  if (step === 'password') {
    return (
      <Layer leave="back" onLeave={() => setStep('email')} title="Choose a password" footer={<Button label="Continue" onPress={create} loading={busy} block />}>
        <PasswordField
          key="password"
          value={password}
          onChangeText={setPassword}
          placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
          autoComplete="new-password"
          textContentType="newPassword"
          autoFocus
          returnKeyType="done"
          onSubmitEditing={create}
        />
        {message}
      </Layer>
    );
  }

  return (
    <>
      <Layer
        leave="back"
        onLeave={() => leaveLayer('/onboarding/welcome')}
        title="What’s your email?"
        footer={
          <>
            <Button label="Continue" onPress={toPassword} block />
            <SocialButtons social={social} />
            {/* Covers Continue with Google and Apple too. */}
            <AgeAndTermsNote />
          </>
        }
      >
        <TextField
          key="email"
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="name@example.com"
          keyboardType="email-address"
          autoComplete="email"
          textContentType="emailAddress"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
          onSubmitEditing={toPassword}
        />
        {message}
        {error === EXISTING_ACCOUNT_MESSAGE && <Button variant="secondary" label="Sign in instead" onPress={() => signIn(address)} block />}
      </Layer>
      <SocialWait provider={social.busy} />
    </>
  );
}
