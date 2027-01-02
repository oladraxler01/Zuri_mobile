import React from 'react';
import { router, type Href } from 'expo-router';
import { Layer, OneNumber, Row, Rows, TextLink } from '@/components/layers';
import { useHomeData } from '@/hooks/use-home-data';
import { formatMinutes } from '@/utils/home-bento';
import { Button, Text } from '@/theme';

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Your week: study time first, then only what there is something to say about. */
export default function WeekScreen() {
  const { data, ready } = useHomeData();
  const { week, today, weakTopic, due, readiness } = data;
  const line = [week.streak > 0 && `${plural(week.streak, 'day')} in a row.`, due.length > 0 && `${plural(due.length, 'thing')} due next.`].filter(Boolean).join(' ');

  return (
    <Layer
      leave="close"
      title="Your week"
      footer={
        <>
          <Button label="Plan the rest" onPress={() => router.push('/(tabs)/plan' as Href)} block />
          <TextLink center label="What did I study?" onPress={() => router.push('/study/history' as Href)} />
        </>
      }
    >
      {ready && (
        <>
          <OneNumber value={formatMinutes(week.minutes)} label={week.goalMinutes ? `studied of ${formatMinutes(week.goalMinutes)}` : 'studied in the last 7 days'} />
          {!!line && <Text>{line}</Text>}
          <Rows>
            {today && (
              <Row
                icon="mic-outline"
                title="Today in class"
                hint={today.classes ? `${plural(today.classes, 'class', 'classes')} recapped` : 'Your notes are being made'}
                onPress={() => router.push('/daily-recap' as Href)}
              />
            )}
            {weakTopic && (
              <Row
                icon="flash-outline"
                title={weakTopic.topic}
                hint="Worth another look"
                onPress={() => router.push({ pathname: '/study/session', params: { courseId: weakTopic.courseId, concept: weakTopic.topic } } as unknown as Href)}
              />
            )}
            {readiness && (
              <Row
                icon="stats-chart-outline"
                title={readiness.label}
                hint={`${readiness.percent}% right so far`}
                onPress={() => router.push({ pathname: '/course/[id]', params: { id: readiness.courseId, tab: 'topics' } } as unknown as Href)}
              />
            )}
            <Row icon="time-outline" title="History" hint="What you opened last" onPress={() => router.push('/history' as Href)} />
          </Rows>
        </>
      )}
    </Layer>
  );
}
