import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { TopicRows } from '@/components/study/topic-rows';
import { AccountMasteryPanel } from '@/components/progress/account-progress';
import { useAcademic } from '@/context/academic-context';
import { useMastery } from '@/hooks/use-mastery';
import { BottomSheet, Button, Text } from '@/theme';

/** Shown before "Show all", so the list never starts as a wall. */
const FIRST = 8;

/** What I know: topics, the ones to work on first. */
export default function WhatIKnowScreen() {
  const { state } = useAcademic();
  const topics = useMastery();
  const [sheet, setSheet] = useSheet<'ways' | 'course' | 'account'>();
  const [all, setAll] = useState(false);
  const tested = topics.filter((t) => t.level !== 'new');
  const list = tested.length ? tested : topics;

  return (
    <>
      <Layer
        leave="back"
        leaveTo="/you/progress"
        title="What I know"
        footer={tested.length ? null : <Button label="Practise" onPress={() => router.push('/study' as Href)} block />}
      >
        {!tested.length && <Text color="text-muted">Answer a few questions first. Then you’ll see what’s strong and what needs work.</Text>}
        <TopicRows topics={all ? topics : list.slice(0, FIRST)} />
        {!all && topics.length > Math.min(FIRST, list.length) && <TextLink label={`Show all ${topics.length}`} onPress={() => setAll(true)} />}
        <TextLink label="See it another way" onPress={() => setSheet('ways')} />
      </Layer>
      <BottomSheet visible={sheet === 'ways'} onDismiss={() => setSheet(null)} title="See it another way">
        <Rows>
          {topics.length > 0 && <Row icon="school-outline" title="By course" onPress={() => setSheet('course')} />}
          <Row
            icon="analytics-outline"
            title="How I learn"
            onPress={() => {
              setSheet(null);
              router.push('/profile/learning' as Href);
            }}
          />
          <Row icon="cloud-outline" title="On all my devices" onPress={() => setSheet('account')} />
        </Rows>
      </BottomSheet>
      <BottomSheet visible={sheet === 'course'} onDismiss={() => setSheet(null)} title="By course">
        <Rows>
          {state.courses
            .filter((c) => topics.some((t) => t.course.id === c.id))
            .map((c) => {
              const mine = topics.filter((t) => t.course.id === c.id);
              const work = mine.filter((t) => t.level === 'weak').length;
              const strong = mine.filter((t) => t.level === 'strong').length;
              return (
                <Row
                  key={c.id}
                  icon="school-outline"
                  title={c.title || c.code}
                  hint={work || strong ? [strong && `${strong} strong`, work && `${work} to work on`].filter(Boolean).join(', ') : 'Not tested yet'}
                  onPress={() => {
                    setSheet(null);
                    router.push(`/course/${c.id}/topics` as Href);
                  }}
                />
              );
            })}
        </Rows>
      </BottomSheet>
      <BottomSheet visible={sheet === 'account'} onDismiss={() => setSheet(null)} title="On all my devices">
        <AccountMasteryPanel />
      </BottomSheet>
    </>
  );
}
