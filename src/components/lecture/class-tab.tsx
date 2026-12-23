import React from 'react';
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { EmptyState } from '@/components/states/state-view';
import { ClassSignals } from '@/components/lecturer/class-signals';
import type { Lecture } from '@/types/lecture';
import { useSchoolWords } from '@/context/school-words-context';
import { useTabStyles } from './tab-styles';

/**
 * Lecturer-only: how the class is doing on this lecture's course. Per-question
 * answers for one lecture aren't recorded by the server yet, so this shows the
 * course's real struggle signals and says plainly what isn't available.
 */
export function ClassTab({ lecture, courseId }: { lecture: Lecture; courseId?: string }) {
  const words = useSchoolWords();
  const t = useTabStyles();
  return (
    <ScrollView contentContainerStyle={t.scroll}>
      {lecture.courseCode ? <ClassSignals courseCode={lecture.courseCode} /> : null}
      <EmptyState
        compact
        icon="chatbubbles-outline"
        title="No class answers yet"
        message={`Zuri doesn't record how students answer this ${words.lecture}'s questions yet. When it does, the results show here.`}
        primary={{
          label: 'Create a revision pack',
          onPress: () => router.push({ pathname: '/teach/revision/[id]', params: { id: 'new', courseId: courseId ?? '' } } as any),
        }}
      />
    </ScrollView>
  );
}
