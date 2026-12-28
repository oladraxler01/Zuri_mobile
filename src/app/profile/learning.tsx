import React from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows, Statement } from '@/components/layers';
import { useProgress } from '@/context/progress-context';
import { practiseTopic } from '@/components/study/topic-rows';
import { useMastery } from '@/hooks/use-mastery';
import { Button, Text } from '@/theme';

const part = (h: number) => (h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening');

/** Three facts from what the student actually did. */
export default function HowILearnScreen() {
  const { events } = useProgress();
  const tested = useMastery().filter((t) => t.score !== null);
  const best = [...tested].sort((a, b) => b.score! - a.score!)[0];
  const weakest = [...tested].sort((a, b) => a.score! - b.score!).find((t) => t !== best && t.level !== 'strong');
  const counts = new Map<string, number>();
  for (const e of events) {
    const p = part(new Date(e.at).getHours());
    counts.set(p, (counts.get(p) ?? 0) + 1);
  }
  const usual = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0];

  if (!tested.length) {
    return (
      <Layer focus leave="back" leaveTo="/(tabs)/you" footer={<Button label="Practise" onPress={() => router.push('/study' as Href)} block />}>
        <Statement>Too early to tell</Statement>
        <Text color="text-muted">Practise a few times and check back.</Text>
      </Layer>
    );
  }
  return (
    <Layer leave="back" leaveTo="/(tabs)/you" title="How I learn">
      <Rows>
        <Row icon="checkmark-circle-outline" title="Strongest" hint={best.concept} onPress={() => practiseTopic(best)} />
        {weakest && <Row icon="alert-circle-outline" title="Needs work" hint={weakest.concept} onPress={() => practiseTopic(weakest)} />}
        {usual && <Row icon="time-outline" title="You study most in the" hint={usual} />}
      </Rows>
    </Layer>
  );
}
