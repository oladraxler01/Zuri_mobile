import React from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Statement, TextLink } from '@/components/layers';
import { Button, Text } from '@/theme';

/** The first thing anyone sees: the name, one line, one button. */
export default function SplashScreen() {
  return (
    <Layer
      tone="forest"
      focus
      footer={
        <>
          <Button label="Get started" onPress={() => router.push('/onboarding/welcome' as Href)} block />
          <TextLink center tone="text-muted" label="I have an account" onPress={() => router.push('/onboarding/sign-in' as Href)} />
        </>
      }
    >
      <Statement>Zuri</Statement>
      <Text variant="title-2" color="text-muted">
        Every lecture. Every class. In focus.
      </Text>
    </Layer>
  );
}
