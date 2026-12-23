import React from 'react';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { ListRow } from '@/theme';
import type { IoniconName } from '@/types/lecture';
import { personLabel } from '@/services/people-api';
import { KIND_ICON, KIND_LABEL, type SharedItemDTO } from '@/services/sharing-api';
import { useSchoolWords } from '@/context/school-words-context';
import { capital, reword } from '@/utils/school-words';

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
  const who = item.mine ? 'You' : personLabel(item.from);
  const meta = item.pending
    ? error
      ? `Couldn’t share: ${reword(error, words)}`
      : `${KIND_LABEL[item.kind]} · Not synced yet`
    : [
        item.official ? `${capital(words.teacher)} · Official` : who,
        KIND_LABEL[item.kind],
        showCourse ? (item.course?.code ?? (item.to_contact ? 'Sent to you' : null)) : null,
        when(item.created_at),
      ]
        .filter(Boolean)
        .join(' · ');
  return (
    <ListRow
      icon={(item.official ? 'ribbon-outline' : KIND_ICON[item.kind]) as IoniconName}
      title={item.title}
      meta={meta}
      onPress={
        item.pending
          ? undefined
          : () =>
              router.push({
                pathname: '/shared/[id]',
                params: { id: item.id },
              } as unknown as Href)
      }
    />
  );
}
