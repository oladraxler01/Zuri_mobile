import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { useTheme } from '@/theme';

/**
 * leximobile://billing/done: where Paystack's "Back to Zuri" button lands.
 * Usually the browser session catches it first; if the link opens the app
 * instead, go back to the plan screen (which re-reads the plan from the server).
 */
export default function BillingDone() {
  const { colors } = useTheme();

  useEffect(() => {
    const t = setTimeout(() => {
      if (router.canGoBack()) router.back();
      else router.replace('/billing' as Href);
    }, 0);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }}>
      <ActivityIndicator color={colors.text} accessibilityLabel="Going back to your plan" />
    </View>
  );
}
