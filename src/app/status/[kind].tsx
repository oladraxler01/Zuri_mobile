import React from 'react';
import { Platform } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Statement, TextLink } from '@/components/layers';
import { UpdateRequiredScreen } from '@/components/store-update';
import { logout } from '@/services/auth-api';
import { Button, Text } from '@/theme';

/**
 * Full-screen states the server can ask for:
 *   /status/session-expired  (HTTP 401)
 *   /status/update-required  (HTTP 426)
 *   /status/maintenance      (HTTP 503)
 */
export default function StatusScreen() {
  const { kind } = useLocalSearchParams<{ kind: string }>();
  const back = () => leaveLayer('/');

  if (kind === 'session-expired') {
    const signIn = () => {
      // Clear the dead tokens but keep the profile, so signing in returns home.
      logout();
      router.replace('/onboarding/sign-in' as Href);
    };
    return (
      <Layer focus footer={<Button label="Sign in" onPress={signIn} block />}>
        <Statement>Please sign in again</Statement>
        <Text color="text-muted">Your recordings are safe on this phone.</Text>
      </Layer>
    );
  }
  if (kind === 'update-required') {
    if (Platform.OS !== 'web') return <UpdateRequiredScreen />;
    return (
      <Layer focus footer={<Button label="Reload" onPress={() => window.location.reload()} block />}>
        <Statement>Time for an update</Statement>
        <Text color="text-muted">It takes a minute. Nothing is lost.</Text>
      </Layer>
    );
  }
  if (kind === 'maintenance') {
    return (
      <Layer
        focus
        footer={
          <>
            <Button label="Record a class" onPress={() => router.replace('/lecture-recording' as Href)} block />
            <TextLink center label="Try again" onPress={back} />
          </>
        }
      >
        <Statement>We’ll be right back</Statement>
        <Text color="text-muted">You can still record.</Text>
      </Layer>
    );
  }
  return (
    <Layer focus footer={<Button label="Go back" onPress={back} block />}>
      <Statement>Something went wrong</Statement>
    </Layer>
  );
}
