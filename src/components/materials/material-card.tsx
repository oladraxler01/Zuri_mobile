import React from 'react';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Row, type RowProps } from '@/components/layers';
import { FEATURES } from '@/constants/features';
import { MATERIAL_CATEGORIES, type Material } from '@/types/material';
import type { IoniconName } from '@/types/lecture';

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

const STATUS: Partial<Record<Material['status'], { text: string; tone: RowProps['hintTone'] }>> = {
  waiting: { text: 'Waiting for internet', tone: 'text-muted' },
  uploading: { text: 'Uploading', tone: 'warning' },
  processing: { text: 'Reading it now', tone: 'warning' },
  failed: { text: 'Couldn’t read', tone: 'danger' },
};

/** One file in a list: its name, and what it is, or what's happening to it. */
export function MaterialCard({ m, showCourse = true }: { m: Material; showCourse?: boolean }) {
  const status = STATUS[m.status];
  const title = m.analysis?.title || m.name;
  const hint = [showCourse && m.courseCode, status?.text ?? categoryLabel(m.category), FEATURES.materialSharing && m.visibility === 'course' && 'shared'].filter(Boolean).join(' · ');
  return (
    <Row
      icon={m.pinned ? 'bookmark' : m.status === 'failed' ? 'alert-circle-outline' : fileIcon(m)}
      title={title}
      hint={hint}
      hintTone={status?.tone}
      onPress={() => router.push(`/material/${m.id}` as Href)}
      accessibilityLabel={`${title}, ${hint}${m.pinned ? ', pinned' : ''}`}
    />
  );
}
