import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Row, Rows, type IconName } from '@/components/layers';
import type { KnownTopic } from '@/hooks/use-mastery';
import { BottomSheet, Text } from '@/theme';
import type { MasteryLevel } from '@/utils/mastery';

const LEVEL: Record<MasteryLevel, { icon: IconName; label: string }> = {
  weak: { icon: 'alert-circle-outline', label: 'Work on this' },
  developing: { icon: 'trending-up-outline', label: 'Getting there' },
  strong: { icon: 'checkmark-circle-outline', label: 'Strong' },
  new: { icon: 'ellipse-outline', label: 'Not tested yet' },
};

export const practiseTopic = (t: { concept: string; course: { id: string } }) =>
  router.push({ pathname: '/study/session', params: { concept: t.concept, courseId: t.course.id } } as unknown as Href);

/** Topics and how well each is known. Tapping one opens what's behind it. */
export function TopicRows({ topics }: { topics: KnownTopic[] }) {
  const [open, setOpen] = useState<KnownTopic | null>(null);
  const close = () => setOpen(null);
  return (
    <>
      <Rows>
        {topics.map((t) => (
          <Row key={`${t.course.id}-${t.concept}`} icon={LEVEL[t.level].icon} title={t.concept} hint={LEVEL[t.level].label} onPress={() => setOpen(t)} />
        ))}
      </Rows>
      <BottomSheet
        visible={!!open}
        onDismiss={close}
        title={open?.concept ?? ''}
        primary={{
          label: 'Practise',
          onPress: () => {
            const t = open!;
            close();
            practiseTopic(t);
          },
        }}
      >
        {open && (
          <>
            <Text color="text-muted">{open.score === null ? 'Not tested yet.' : `${open.score}% right over ${open.attempts} ${open.attempts === 1 ? 'answer' : 'answers'}. Newer answers count more.`}</Text>
            {!!open.summary && <Text>{open.summary}</Text>}
            <Rows>
              {open.sources.map((s) => (
                <Row
                  key={s.id}
                  icon={s.kind === 'lecture' ? 'mic-outline' : 'document-text-outline'}
                  title={s.title}
                  onPress={() => {
                    close();
                    router.push(`/${s.kind}/${s.id}` as Href);
                  }}
                />
              ))}
            </Rows>
          </>
        )}
      </BottomSheet>
    </>
  );
}
