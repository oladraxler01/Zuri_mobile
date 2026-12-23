import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { FEATURES } from '@/constants/features';
import { MATERIAL_CATEGORIES, type Material } from '@/types/material';
import type { IoniconName } from '@/types/lecture';
import { makeStyles, useTheme } from '@/theme';

export function fileIcon(m: Pick<Material, 'name' | 'mimeType'>): IoniconName {
  const n = m.name.toLowerCase();
  const t = m.mimeType ?? '';
  if (t.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic)$/.test(n)) return 'image-outline';
  if (t.includes('pdf') || n.endsWith('.pdf')) return 'document-attach-outline';
  if (/\.(pptx?|key)$/.test(n) || t.includes('presentation')) return 'easel-outline';
  if (/\.(docx?|rtf|odt)$/.test(n) || t.includes('word')) return 'document-text-outline';
  if (/\.(txt|md|markdown)$/.test(n) || t.startsWith('text/')) return 'reader-outline';
  return 'document-outline';
}

export function formatSize(bytes?: number) {
  if (!bytes) return '';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function categoryLabel(key: Material['category']) {
  return MATERIAL_CATEGORIES.find((c) => c.key === key)?.label ?? 'Other';
}

function StatusLine({ m }: { m: Material }) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (m.status === 'ready') return null;
  const map: Record<string, { text: string; color: string; icon: IoniconName }> = {
    waiting: { text: 'Waiting for internet', color: colors['text-muted'], icon: 'cloud-offline-outline' },
    uploading: { text: `Uploading ${Math.round(Number(m.progress ?? 0) * 100)}%`, color: colors['accent-text'], icon: 'sync' },
    processing: { text: 'Reading the document…', color: colors['accent-text'], icon: 'sync' },
    failed: { text: 'Couldn’t process · tap to retry', color: colors.danger, icon: 'alert-circle' },
  };
  const s = map[m.status];
  return (
    <View style={styles.status}>
      <Ionicons name={s.icon} size={12} color={s.color} />
      <Text style={[styles.statusText, { color: s.color }]}>{s.text}</Text>
    </View>
  );
}

export function MaterialCard({ m, showCourse = true }: { m: Material; showCourse?: boolean }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      onPress={() => router.push(`/material/${m.id}` as Href)}
      accessibilityRole="button"
      accessibilityLabel={m.analysis?.title ?? m.name}
    >
      <View style={styles.icon}>
        <Ionicons name={fileIcon(m)} size={20} color={colors.text} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.eyebrow}>
          {showCourse && m.courseCode ? `${m.courseCode} · ` : ''}
          {categoryLabel(m.category).toUpperCase()}
        </Text>
        <Text style={styles.title} numberOfLines={2}>
          {m.analysis?.title ?? m.name}
        </Text>
        <Text style={styles.meta} numberOfLines={1}>
          {[m.analysis?.title ? m.name : '', formatSize(m.sizeBytes)].filter(Boolean).join(' · ')}
        </Text>
        <StatusLine m={m} />
      </View>
      {m.pinned && <Ionicons name="bookmark" size={16} color={colors['accent-text']} />}
      {FEATURES.classmates && m.visibility === 'course' && <Ionicons name="people-outline" size={16} color={colors['text-subtle']} />}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[4],
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: t.space[4],
   boxShadow: t.shadows.card },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  icon: {
    width: 42,
    height: 48,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  eyebrow: { ...t.type.eyebrow, color: t.colors['accent-text'], marginBottom: 2 },
  title: { ...t.type.subhead, color: t.colors.text },
  meta: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: 2 },
  status: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], marginTop: t.space[2] },
  statusText: { ...t.type.caption, },
}));
