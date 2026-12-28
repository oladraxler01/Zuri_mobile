import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, leaveLayer, Statement } from '@/components/layers';
import { useLectures } from '@/context/lectures-context';
import { useSchoolWords } from '@/context/school-words-context';
import { useOpened } from '@/services/home-memory';
import { Button } from '@/theme';
import type { Lecture, LectureAnalysis } from '@/types/lecture';

type Ready = Lecture & { analysis: LectureAnalysis };

/** The lecture a layer is about, from its address. Draws its own "not here any more" screen. */
export function withLecture(Screen: React.ComponentType<{ lecture: Ready }>) {
  return function LectureLayer() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { getLecture, loaded } = useLectures();
    const lecture = getLecture(id);
    useOpened('lecture', lecture?.id);
    if (!loaded) return <Layer leave="back" />;
    if (!lecture?.analysis) return <LectureGone />;
    return <Screen lecture={lecture as Ready} />;
  };
}

export function LectureGone() {
  const words = useSchoolWords();
  const back = () => leaveLayer('/lectures');
  return (
    <Layer focus leave="back" onLeave={back} footer={<Button label="Go back" onPress={back} block />}>
      <Statement>{`This ${words.lecture} isn’t on your phone any more`}</Statement>
    </Layer>
  );
}
