import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { AgeAndTermsNote } from '@/components/age-and-terms-note';
import { PasswordField } from '@/components/auth/password-field';
import { SocialButtons } from '@/components/auth/social-buttons';
import { SocialWait } from '@/components/auth/social-wait';
import { Layer, leaveLayer, TextLink } from '@/components/layers';
import { useAfterSignIn } from '@/hooks/use-after-sign-in';
import { useSocialSignIn } from '@/hooks/use-social-sign-in';
import { login, resendVerification, setPendingSignIn } from '@/services/auth-api';
import { Button, Text, TextField } from '@/theme';
import { isValidEmail } from '@/utils/validation';

export default function SignInScreen() {
  // Sign up sends people here with their email when the account already exists.
  const params = useLocalSearchParams<{ email?: string }>();
  const [email, setEmail] = useState(typeof params.email === 'string' ? params.email : '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const social = useSocialSignIn(setError);
  const afterSignIn = useAfterSignIn();
  const address = email.trim().toLowerCase();

  const signIn = async () => {
    if (busy) return;
    if (!isValidEmail(address)) return setError('Enter a valid email address.');
    if (!password) return setError('Enter your password.');
    setError('');
    setBusy(true);
    try {
      const result = await login(address, password);
      if (result.status === 'needs-verification') {
        // The account exists but its email was never confirmed: send a fresh code.
        setPendingSignIn({ email: address, password, userId: result.userId });
        await resendVerification(address).catch(() => {});
        router.push({ pathname: '/onboarding/verify', params: { email: address, userId: result.userId } } as unknown as Href);
        return;
      }
      // The server's role first, then the role this phone remembers for the account.
      await afterSignIn(result.user, { freshStart: result.freshStart });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'We couldn’t sign you in. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Layer
        leave="back"
        onLeave={() => leaveLayer('/onboarding/welcome')}
        title="Welcome back"
        footer={
          <>
            <Button label="Sign in" onPress={signIn} loading={busy} block />
            <SocialButtons social={social} />
            {/* Google and Apple can make a new account here. */}
            {social.any && <AgeAndTermsNote />}
          </>
        }
      >
        <TextField
          label="Email"
          value={email}
          onChangeText={setEmail}
          placeholder="name@example.com"
          keyboardType="email-address"
          autoComplete="email"
          textContentType="username"
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="next"
        />
        <PasswordField value={password} onChangeText={setPassword} autoComplete="current-password" textContentType="password" returnKeyType="done" onSubmitEditing={signIn} />
        {!!error && (
          <Text color="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        )}
        <TextLink label="Forgot password?" onPress={() => router.push({ pathname: '/onboarding/forgot-password', params: { email: address } } as unknown as Href)} />
      </Layer>
      <SocialWait provider={social.busy} />
    </>
  );
}
