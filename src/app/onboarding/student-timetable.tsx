import React from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { TimetableImport } from '@/components/academic/timetable-import';
import { Layer, leaveLayer, TextLink } from '@/components/layers';
import { SETUP_STEPS } from '@/hooks/use-finish-setup';

/** Add a timetable: from a file, or by hand. During set-up (?setup=1), and any time later from Home. */
export default function AddTimetableScreen() {
  const { setup } = useLocalSearchParams<{ setup?: string }>();
  const review = (message?: string) =>
    router.push({ pathname: '/onboarding/timetable-review', params: { ...(setup ? { setup } : {}), ...(message ? { message } : {}) } } as unknown as Href);
  return (
    <Layer
      leave="back"
      onLeave={() => leaveLayer(setup ? '/onboarding/student-courses' : '/(tabs)')}
      step={setup ? { at: 4, of: SETUP_STEPS } : undefined}
      title="Add your timetable"
    >
      <TimetableImport onSaved={review} />
      <TextLink label="Build it by hand" onPress={() => review()} />
    </Layer>
  );
}
