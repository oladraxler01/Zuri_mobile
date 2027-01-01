import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { useGrid } from '@/components/layers/use-grid';
import { Button, makeStyles, MAX_FONT_SCALE, Text, useTheme } from '@/theme';
import { findZuriLink } from '@/utils/zuri-link';

/**
 * Where a Zuri link is pasted. The clipboard is read only when Paste is tapped, and a right link opens
 * straight away. iPhones use Apple's own paste button, so they don't ask for permission first.
 */
export function LinkEntry({ onOpen }: { onOpen: (href: string) => void }) {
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
  );
}

const useStyles = makeStyles((t) => ({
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
  grow: { flex: 1, minWidth: 0 },
}));
