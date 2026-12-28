import React from 'react';
import { router, type Href } from 'expo-router';
import { AgeAndTermsNote } from '@/components/age-and-terms-note';
import { Layer, Statement } from '@/components/layers';
import { Button } from '@/theme';

export default function WelcomeScreen() {
  return (
    <Layer
      focus
      footer={
        <>
          <Button label="Create account" onPress={() => router.push('/onboarding/sign-up' as Href)} block />
          <Button variant="secondary" label="Sign in" onPress={() => router.push('/onboarding/sign-in' as Href)} block />
          {/* In sight, not behind a link: the store rules and the law ask for it where accounts are made. */}
          <AgeAndTermsNote />
        </>
      }
    >
      <Statement>Your lectures, turned into notes you can study.</Statement>
    </Layer>
  );
}
