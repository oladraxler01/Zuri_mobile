import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { useProgress } from '@/context/progress-context';
import { useMastery } from '@/hooks/use-mastery';
import { BottomSheet, Button, Text } from '@/theme';
import { buildSession } from '@/utils/study-session';

const start = (params: Record<string, string> = {}) => router.push({ pathname: '/study/session', params } as unknown as Href);

/** Practise: one button. What to practise instead is behind it. */
export default function PractiseScreen() {
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { events } = useProgress();
  const topics = useMastery();
  const [choosing, setChoosing] = useState(false);
  const leave = () => leaveLayer('/(tabs)');
  const ready = buildSession({ size: 1 }, { lectures, materials, events }).length > 0;

  if (!ready) {
    return (
      <Layer
        focus
        leave="close"
        onLeave={leave}
        footer={
          <>
            <Button label="Record a class" onPress={() => router.push({ pathname: '/lecture-recording', params: { quick: '1' } } as unknown as Href)} block />
            <TextLink center label="Upload notes instead" onPress={() => router.push('/material/new' as Href)} />
          </>
        }
      >
        <Mark icon="flash-outline" />
        <Statement>Nothing to practise yet</Statement>
        <Text variant="title-2" color="text-muted">
          Zuri makes practice from your own lectures and notes.
        </Text>
      </Layer>
    );
  }

  const weakest = topics.find((t) => t.level === 'weak' || t.level === 'developing');
  const courses = state.courses.filter((c) => topics.some((t) => t.course.id === c.id));
  const choose = (params: Record<string, string>) => {
    setChoosing(false);
    start(params);
  };

  return (
    <>
      <Layer
        focus
        leave="close"
        onLeave={leave}
        footer={
          <>
            <Button label="Start" accessibilityLabel="Start practising" onPress={() => start()} block />
            <TextLink center label="Choose something else" onPress={() => setChoosing(true)} />
          </>
        }
      >
        <Mark icon="flash-outline" />
        <Statement>Ready for 10 minutes?</Statement>
        <Text variant="title-2" color="text-muted">
          {weakest ? `It starts with what you know least, like ${weakest.concept}.` : 'Questions and cards from your own classes.'}
        </Text>
      </Layer>
      <BottomSheet visible={choosing} onDismiss={() => setChoosing(false)} title="What do you want to practise?">
        <Rows>
          {weakest && <Row icon="flash-outline" title="My weak topics" onPress={() => choose({ mode: 'weak' })} />}
          {courses.map((c) => (
            <Row key={c.id} icon="school-outline" title={c.title || c.code} hint={c.code} onPress={() => choose({ courseId: c.id })} />
          ))}
        </Rows>
      </BottomSheet>
    </>
  );
}
