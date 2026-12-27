import React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { useSocialSignIn } from '@/hooks/use-social-sign-in';
import { makeStyles, Text, useTheme } from '@/theme';

/** Continue with Google or Apple, for whichever this device and build have. */
export function SocialButtons({ social }: { social: ReturnType<typeof useSocialSignIn> }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const list = [
    // Google's own brand colour: a third-party mark, not a Zuri token.
    // eslint-disable-next-line no-restricted-syntax
    ...(social.google ? [{ id: 'google' as const, name: 'Google', icon: 'logo-google' as const, tint: '#EA4335' }] : []),
    ...(social.apple ? [{ id: 'apple' as const, name: 'Apple', icon: 'logo-apple' as const, tint: colors.text }] : []),
  ];
  if (!list.length) return null;
  return (
    <View style={styles.list}>
      {list.map((p) => (
        <Pressable
          key={p.id}
          onPress={() => social.signIn(p.id)}
          disabled={!!social.busy}
          accessibilityRole="button"
          accessibilityLabel={`Continue with ${p.name}`}
          style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        >
          {social.busy === p.id ? <ActivityIndicator color={colors.text} /> : <Ionicons name={p.icon} size={size['icon-md']} color={p.tint} />}
          <Text variant="headline">{`Continue with ${p.name}`}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  list: { gap: t.space[2] },
  button: {
    minHeight: t.size['control-height'],
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[3],
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors['border-strong'],
  },
  pressed: { backgroundColor: t.colors.tint },
}));
