import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { useTheme } from '@/theme';

/**
 * leximobile://sso-callback: where the Google / Apple page returns after a sign-in.
 * The browser session in clerk-auth.ts reads the link, and +native-intent.tsx keeps
 * it from opening as a screen. If it ever does, go to the start screen, which sends
 * a signed-in person on: never "back", which could undo the step the sign-in reached.
 */
export default function SsoCallback() {
  const { colors } = useTheme();

  useEffect(() => {
    const t = setTimeout(() => {
      router.replace('/' as Href);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
      <ActivityIndicator color={colors.text} accessibilityLabel="Signing you in" />
    </View>
  );
}
