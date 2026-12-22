import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { SourceHit } from '@/utils/source-search';
import { makeStyles, useTheme } from '@/theme';

/** A cited source: quote + where it came from; tap to open it at that spot. */
export function SourceCard({ hit, index }: { hit: SourceHit; index?: number }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const open = () => {
    if (hit.kind === 'lecture') {
      router.push({ pathname: '/lecture/[id]', params: { id: hit.id, tab: 'transcript', t: String(hit.seconds ?? 0) } } as any);
    } else if (hit.kind === 'paper') {
      router.push({ pathname: '/scholar/paper/[id]', params: { id: hit.id } } as any);
    } else {
      router.push({ pathname: '/material/[id]', params: { id: hit.id, tab: 'passages' } } as any);
    }
  };
  return (
    <Pressable
      onPress={open}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={`Source: ${hit.title}, ${hit.location}`}
    >
      <View style={styles.head}>
        {index !== undefined && (
          <View style={styles.num}>
            <Text style={styles.numText}>{index + 1}</Text>
          </View>
        )}
        <Ionicons name={hit.kind === 'lecture' ? 'mic-outline' : hit.kind === 'paper' ? 'library-outline' : 'document-text-outline'} size={14} color={colors['accent-text']} />
        <Text style={styles.title} numberOfLines={1}>
          {hit.courseCode ? `${hit.courseCode} · ` : ''}
          {hit.title}
        </Text>
        <Text style={styles.loc}>{hit.location}</Text>
      </View>
      <Text style={styles.quote} numberOfLines={4}>
        “{hit.text}”
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: t.space[3],
    gap: t.space[2],
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  num: {
    width: 18,
    height: 18,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numText: { ...t.type.caption, color: t.colors['on-primary'] },
  title: { ...t.type.caption, flex: 1, color: t.colors.text },
  loc: { ...t.type.caption, color: t.colors['accent-text'], fontVariant: ['tabular-nums'] },
  quote: { ...t.type.footnote, color: t.colors['text-muted'], fontStyle: 'italic' },
}));
