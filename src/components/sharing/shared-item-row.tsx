import React from 'react';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Row } from '@/components/layers';
import type { IoniconName } from '@/types/lecture';
import { personLabel } from '@/services/people-api';
import { askFirst } from '@/services/ask-first';
import { dropQueued, flushQueue, KIND_ICON, KIND_LABEL, type SharedItemDTO } from '@/services/sharing-api';
import { useSchoolWords } from '@/context/school-words-context';
import { reword } from '@/utils/school-words';

export function when(iso: string): string {
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  if (days < 1) return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (days < 7) return d.toLocaleDateString([], { weekday: 'short' });
  return d.toLocaleDateString();
}

/** One shared item in a feed or the library. Queued items say they're not synced yet. */
export function SharedItemRow({ item, showCourse, error }: { item: SharedItemDTO; showCourse?: boolean; error?: string }) {
  const words = useSchoolWords();
  const from = item.official ? `your ${words.teacher}` : item.mine ? 'you' : personLabel(item.from);
  const hint = item.pending
    ? error
      ? `Couldn’t share: ${reword(error, words)}`
      : 'Waiting for internet'
    : [`From ${from}`, showCourse ? item.course?.code : null, when(item.created_at)].filter(Boolean).join(' · ');
  const waiting = () =>
    askFirst(item.title, error ? reword(error, words) : 'It goes out by itself when you’re back online.', [
      { text: 'Close', style: 'cancel' },
      { text: 'Don’t send it', style: 'destructive', onPress: () => void dropQueued(item.id) },
      { text: 'Try now', onPress: () => void flushQueue().catch(() => {}) },
    ]);
  return (
    <Row
      icon={KIND_ICON[item.kind] as IoniconName}
      title={item.title}
      hint={hint}
      hintTone={error ? 'danger' : undefined}
      accessibilityLabel={`${item.title}, ${KIND_LABEL[item.kind]}, ${hint}`}
      onPress={item.pending ? waiting : () => router.push({ pathname: '/shared/[id]', params: { id: item.id } } as unknown as Href)}
    />
  );
}
