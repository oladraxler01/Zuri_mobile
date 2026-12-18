import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text, useTheme } from '@/theme';
import type { SocialProvider } from '@/services/social-auth';

const NAME: Record<SocialProvider, string> = { google: 'Google', apple: 'Apple' };

/**
 * Covers the sign-in / sign-up screen while Google or Apple is signing someone in,
 * until Zuri has their session and has moved them on. Nothing behind it can be
 * used in the meantime. Drawn in the screen, not as a Modal: on iPhone a Modal
 * would stop Apple's own sheet from opening.
 */
export function SocialWait({ provider }: { provider: SocialProvider | null }) {
  const { colors } = useTheme();
  if (!provider) return null;
  return (
    <View
      style={[StyleSheet.absoluteFill, styles.wrap, { backgroundColor: colors.surface }]}
      accessibilityViewIsModal
      accessibilityLiveRegion="polite"
      pointerEvents="auto"
    >
      <ActivityIndicator size="large" color={colors.text} />
      <Text variant="headline" style={styles.center}>
        Waiting for {NAME[provider]}…
      </Text>
      <Text variant="callout" color="text-muted" style={styles.center}>
        Finish on {NAME[provider]}’s page. Zuri opens once {NAME[provider]} confirms it’s you.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32, zIndex: 10, elevation: 10 },
  center: { textAlign: 'center' },
});
