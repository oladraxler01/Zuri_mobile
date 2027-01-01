import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useGrid } from '@/components/layers/use-grid';
import { Button, makeStyles, MAX_FONT_SCALE, Text, useTheme } from '@/theme';
import { findZuriLink } from '@/utils/zuri-link';

/**
 * The link box on Home. The clipboard is read only when Paste is tapped, and a right link opens
 * straight away. iPhones use Apple's own paste button, so they don't ask for permission first.
 */
export function LinkCard({ onOpen, onMake }: { onOpen: (href: string) => void; onMake: () => void }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const small = useGrid().size === 'small';
  const [typed, setTyped] = useState('');
  const [problem, setProblem] = useState('');

  const open = (text: string) => {
    const found = findZuriLink(text);
    if ('problem' in found) return setProblem(found.problem);
    setTyped('');
    setProblem('');
    onOpen(found.href);
  };
  const paste = async () => open(await Clipboard.getStringAsync().catch(() => ''));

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
      <View style={styles.entry}>
        <View style={[styles.field, !!problem && styles.fieldWrong]}>
          {!small && <Ionicons name="link-outline" size={size['icon-md']} color={colors['text-muted']} />}
          <TextInput
            value={typed}
            onChangeText={(text) => {
              setTyped(text);
              setProblem('');
              // Pasted with the keyboard instead of the button: it opens just the same.
              if (text.length - typed.length > 1 && 'href' in findZuriLink(text)) open(text);
            }}
            onSubmitEditing={() => open(typed)}
            placeholder="Paste a Zuri link"
            placeholderTextColor={colors['text-subtle']}
            accessibilityLabel="Paste a Zuri link"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            returnKeyType="go"
            maxFontSizeMultiplier={MAX_FONT_SCALE}
            style={styles.input}
          />
          {Clipboard.isPasteButtonAvailable ? (
            <Clipboard.ClipboardPasteButton
              style={styles.systemPaste}
              backgroundColor={colors.primary}
              foregroundColor={colors['on-primary']}
              cornerStyle="large"
              displayMode="labelOnly"
              acceptedContentTypes={['plain-text', 'url']}
              onPress={(got) => open(got.type === 'text' ? got.text : '')}
            />
          ) : (
            <Button label="Paste" onPress={paste} style={styles.paste} />
          )}
        </View>
        {!!problem && (
          <View style={styles.problem} accessibilityLiveRegion="polite">
            <Ionicons name="alert-circle-outline" size={size['icon-md']} color={colors.danger} />
            <Text variant="subhead" color="danger" style={styles.grow}>
              {problem}
            </Text>
          </View>
        )}
      </View>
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
  entry: { gap: t.space[2] },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    paddingLeft: t.space[4],
    paddingRight: 3,
    minHeight: 56,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors['border-strong'],
    backgroundColor: t.colors['surface-raised'],
  },
  fieldWrong: { borderColor: t.colors.danger },
  input: { ...t.type.body, flex: 1, minWidth: 0, minHeight: t.size['touch-target'], paddingVertical: 0, color: t.colors.text },
  paste: { alignSelf: 'center', minHeight: t.size['touch-target'], paddingHorizontal: t.space[4], borderRadius: t.radius.md - 3 },
  systemPaste: { width: 84, height: t.size['touch-target'] },
  problem: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  make: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size['touch-target'] },
  grow: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
}));
