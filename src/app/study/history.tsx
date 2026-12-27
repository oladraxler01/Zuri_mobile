import React, { useState } from 'react';
import { View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Layer, OneNumber, Row, Rows, TextLink } from '@/components/layers';
import { ActivityList, activityFor } from '@/components/course/course-topics';
import { AccountStatsPanel } from '@/components/progress/account-progress';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { useProgress } from '@/context/progress-context';
import { useHomeData } from '@/hooks/use-home-data';
import { BottomSheet, Button, Text } from '@/theme';
import { formatMinutes } from '@/utils/home-bento';

/** Study history: one number, then each day, then everything, as far as you want to go. */
export default function StudyHistoryScreen() {
  const { week } = useHomeData().data;
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { assessments } = usePlanner();
  const { events } = useProgress();
  const [sheet, setSheet] = useState<'days' | 'account' | null>(null);
  const [all, setAll] = useState(false);
  const answers = events.filter((e) => e.type === 'quiz-answer');
  const right = answers.filter((e) => e.correct).length;

  return (
    <>
      <Layer
        leave="back"
        leaveTo="/you/progress"
        title="Study history"
        footer={
          <>
            <Button variant="secondary" label="See each day" onPress={() => setSheet('days')} block />
            <TextLink center label="Replay my week" onPress={() => router.push('/companion/week' as Href)} />
          </>
        }
      >
        <OneNumber value={formatMinutes(week.minutes)} label="studied in the last 7 days" />
        <Text>
          {[week.streak > 0 && `${week.streak} ${week.streak === 1 ? 'day' : 'days'} in a row.`, answers.length > 0 && `${right} of ${answers.length} answers right so far.`].filter(Boolean).join(' ') ||
            'Practise once and it shows here.'}
        </Text>
        <TextLink label="On all my devices" onPress={() => setSheet('account')} />
        {all ? <ActivityList items={activityFor({ lectures, materials, assessments, events })} /> : <TextLink label="Everything I’ve done" onPress={() => setAll(true)} />}
      </Layer>
      <BottomSheet visible={sheet === 'days'} onDismiss={() => setSheet(null)} title="Each day" primary={{ label: 'OK', onPress: () => setSheet(null) }}>
        <Rows>
          {[...week.days].reverse().map((d, i) => (
            <Row key={d.key} title={i === 0 ? 'Today' : i === 1 ? 'Yesterday' : new Date(`${d.key}T00:00:00`).toLocaleDateString([], { weekday: 'long' })} hint={d.minutes ? formatMinutes(d.minutes) : 'Nothing'} />
          ))}
        </Rows>
      </BottomSheet>
      <BottomSheet visible={sheet === 'account'} onDismiss={() => setSheet(null)} title="On all my devices">
        <View>
          <AccountStatsPanel />
        </View>
      </BottomSheet>
    </>
  );
}
