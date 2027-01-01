import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinkEntry } from '@/components/link-entry';
import { makeStyles, Text, useTheme } from '@/theme';

/** The link box on Home: open one, or make one. */
export function LinkCard({ onOpen, onMake }: { onOpen: (href: string) => void; onMake: () => void }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <View style={styles.card}>
      <View style={styles.art} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <View style={[styles.bubble, styles.big]} />
        <View style={[styles.bubble, styles.small]} />
        <View style={[styles.bubble, styles.pale]} />
        <View style={[styles.bubble, styles.gold]} />
      </View>
      <View>
        <Text variant="title-2" color="on-tint" accessibilityRole="header">
          Got a link?
        </Text>
        <Text variant="footnote" color="text-muted">
          See the notes and courses inside.
        </Text>
      </View>
      <LinkEntry onOpen={onOpen} />
      <Pressable onPress={onMake} accessibilityRole="button" style={({ pressed }) => [styles.make, pressed && styles.pressed]}>
        <Ionicons name="add-circle-outline" size={size['icon-md']} color={colors['on-tint']} />
        <Text variant="subhead" color="on-tint" style={styles.grow}>
          Make a link for your class
        </Text>
        <Ionicons name="chevron-forward" size={size['icon-sm']} color={colors['text-muted']} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors.tint, borderRadius: t.radius.lg, overflow: 'hidden', paddingHorizontal: t.space[4], paddingTop: t.space[5], paddingBottom: t.space[1], gap: t.space[3] },
  art: { position: 'absolute', top: 0, right: 0, width: 148, height: 104 },
  bubble: { position: 'absolute', borderRadius: t.radius.full, backgroundColor: t.colors['on-tint'] },
  big: { width: 132, height: 132, top: -44, right: -32, opacity: 0.06 },
  small: { width: 58, height: 58, top: 18, right: 78, opacity: 0.07 },
  pale: { width: 44, height: 44, top: 58, right: -16, opacity: 0.45, backgroundColor: t.colors['surface-raised'] },
  gold: { width: 22, height: 22, top: 10, right: 42, backgroundColor: t.colors.accent },
  make: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size['touch-target'] },
  grow: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
}));
