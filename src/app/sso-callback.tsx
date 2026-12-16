import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { useTheme } from '@/theme';

/**
 * leximobile://sso-callback: where the Google / Apple page returns after a sign-in.
 * The browser session in clerk-auth.ts reads the link; Android also opens it as a
 * screen, so step straight back to the one that started the sign-in.
 */
export default function SsoCallback() {
  const { colors } = useTheme();

  useEffect(() => {
    const t = setTimeout(() => {
      if (router.canGoBack()) router.back();
      else router.replace('/' as Href);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
      <ActivityIndicator color={colors.text} accessibilityLabel="Signing you in" />
    </View>
  );
}
