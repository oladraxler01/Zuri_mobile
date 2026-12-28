import React from 'react';
import { router, type Href } from 'expo-router';
import { TimetableImport } from '@/components/academic/timetable-import';
import { Layer, leaveLayer, TextLink } from '@/components/layers';

/** Add a timetable: from a file, or by hand. */
export default function AddTimetableScreen() {
  const review = (message?: string) =>
    router.push({ pathname: '/onboarding/timetable-review', params: message ? { message } : {} } as unknown as Href);
  return (
    <Layer
      leave="back"
      onLeave={() => leaveLayer('/(tabs)')}
      title="Add your timetable"
    >
      <TimetableImport onSaved={review} />
      <TextLink label="Build it by hand" onPress={() => review()} />
    </Layer>
  );
}
