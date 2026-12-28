import React from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Mark, Statement, TextLink } from '@/components/layers';
import { requestTutorial } from '@/components/tutorial/tutorial-store';
import { useAcademic } from '@/context/academic-context';
import { useSession } from '@/context/session-context';
import { Button } from '@/theme';

/** Set-up is done: learn by trying, or go straight in. */
export default function ReadyScreen() {
  const { state } = useAcademic();
  const { user } = useSession();
  const first = state.studentName.trim().split(/\s+/)[0];

  return (
    <Layer
      tone="forest"
      focus
      footer={
        <>
          <Button
            label="See how it works"
            onPress={() => {
              requestTutorial(user?.id);
              router.replace('/(tabs)' as Href);
            }}
            block
          />
          <TextLink center tone="text-muted" label="Go to Home" onPress={() => router.replace('/(tabs)' as Href)} />
        </>
      }
    >
      <Mark icon="checkmark" />
      <Statement>{`You’re ready${first ? `, ${first}` : ''}`}</Statement>
    </Layer>
  );
}
