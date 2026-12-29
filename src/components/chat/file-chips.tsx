import React, { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isPhoto, type ChatFile } from '@/services/chat-files';
import { makeStyles, Text, useTheme } from '@/theme';

/** Photos and files with a question: before sending (each with a remove button) and in the chat. */
export function FileChips({ files, onRemove, end }: { files: ChatFile[]; onRemove?: (index: number) => void; end?: boolean }) {
  const styles = useStyles();
  return (
    <View style={[styles.row, end && styles.end]}>
      {files.map((f, i) => (
        <Chip key={`${f.uri}-${i}`} file={f} onRemove={onRemove && (() => onRemove(i))} />
      ))}
    </View>
  );
}

function Chip({ file, onRemove }: { file: ChatFile; onRemove?: () => void }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  /** The phone clears its cache when it runs low: the name still shows. */
  const [gone, setGone] = useState(false);
  const photo = isPhoto(file) && !gone;
  return (
    <View style={styles.chip}>
      {photo ? (
        <Image source={{ uri: file.uri }} style={styles.photo} onError={() => setGone(true)} accessible accessibilityRole="image" accessibilityLabel={`Attached: ${file.name}`} />
      ) : (
        <View style={styles.file} accessible accessibilityLabel={`Attached: ${file.name}`}>
          <Ionicons name={isPhoto(file) ? 'image-outline' : 'document-text-outline'} size={size['icon-md']} color={colors.text} />
          <Text variant="footnote" numberOfLines={1} style={styles.name}>
            {file.name}
          </Text>
        </View>
      )}
      {onRemove && (
        <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={`Remove ${file.name}`} hitSlop={12} style={styles.remove}>
          <Ionicons name="close" size={size['icon-sm']} color={colors['on-primary']} />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  end: { justifyContent: 'flex-end' },
  chip: { maxWidth: '100%' },
  photo: { width: 72, height: 72, borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors['surface-sunken'] },
  file: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    maxWidth: 200,
    minHeight: t.size['touch-target'],
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.md,
    backgroundColor: t.colors['surface-sunken'],
  },
  name: { flexShrink: 1 },
  remove: {
    position: 'absolute',
    top: -6,
    right: -6,
    width: 24,
    height: 24,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.primary,
  },
}));
