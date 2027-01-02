import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { AgeAndTermsNote } from '@/components/age-and-terms-note';
import { Layer, Statement, TextLink } from '@/components/layers';
import { LinkEntry } from '@/components/link-entry';
import { BottomSheet, Button, Text } from '@/theme';

export default function WelcomeScreen() {
  const [pasting, setPasting] = useState(false);
  return (
    <>
      <Layer
        focus
        footer={
          <>
            <Button label="Create account" onPress={() => router.push('/onboarding/sign-up' as Href)} block />
            <Button variant="secondary" label="Sign in" onPress={() => router.push('/onboarding/sign-in' as Href)} block />
            <TextLink center label="I have a link" onPress={() => setPasting(true)} />
            {/* In sight, not behind a link: the store rules and the law ask for it where accounts are made. */}
            <AgeAndTermsNote />
          </>
        }
      >
        <Statement>Your lectures, turned into notes you can study.</Statement>
      </Layer>
      <BottomSheet visible={pasting} onDismiss={() => setPasting(false)} title="Got a link?">
        <Text color="text-muted">See what’s inside first. Zuri adds it for you once you have an account.</Text>
        <LinkEntry
          onOpen={(href) => {
            setPasting(false);
            router.push(href as Href);
          }}
        />
      </BottomSheet>
    </>
  );
}
