import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, Mark, Row, Rows, TextLink } from '@/components/layers';
import { LectureCard } from '@/components/lecture/lecture-card';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { BottomSheet, Button, Skeleton, Text } from '@/theme';

const UNSORTED = '__unsorted';
const record = () => router.push({ pathname: '/lecture-recording', params: { quick: '1' } } as unknown as Href);

/** Every lecture, newest first. Searching is the app's one search screen. */
export default function LecturesScreen() {
  const params = useLocalSearchParams<{ courseId?: string }>();
  const { lectures, loaded } = useLectures();
  const { state } = useAcademic();
  const [filter, setFilter] = useState<string | null>(params.courseId ?? null);
  const [choosing, setChoosing] = useState(false);

  // Quick recordings not put into a course yet (or whose course was removed).
  const sorted = (id?: string) => !!id && state.courses.some((c) => c.id === id);
  const unsorted = lectures.filter((l) => !sorted(l.courseId)).length;
  const courses = state.courses.filter((c) => lectures.some((l) => l.courseId === c.id));
  const list = lectures
    .filter((l) => !filter || (filter === UNSORTED ? !sorted(l.courseId) : l.courseId === filter))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const only = filter === UNSORTED ? 'Unsorted' : state.courses.find((c) => c.id === filter)?.code;
  const pick = (f: string | null) => {
    setFilter(f);
    setChoosing(false);
  };

  if (loaded && !lectures.length) {
    return (
      <Layer focus leave="back" footer={<Button label="Record" accessibilityLabel="Record a class" onPress={record} block />}>
        <Mark icon="mic-outline" />
        <Text variant="title-1">Record your first class</Text>
        <Text color="text-muted">Your notes will appear here.</Text>
      </Layer>
    );
  }
  return (
    <>
      <Layer
        leave="back"
        label={only}
        title="Lectures"
        actions={[{ icon: 'search-outline', label: 'Search', onPress: () => router.push('/search' as Href) }]}
      >
        {!loaded && <Skeleton height={60} />}
        {(courses.length > 1 || unsorted > 0) && <TextLink label={only ? `Only ${only}. Change` : 'Show one course'} onPress={() => setChoosing(true)} />}
        <Rows>
          {list.map((l) => (
            <LectureCard key={l.id} lecture={l} />
          ))}
        </Rows>
        {loaded && !list.length && <Text color="text-muted">Nothing recorded here yet.</Text>}
        {lectures.length > 0 && <TextLink label="What did I cover today?" onPress={() => router.push('/daily-recap' as Href)} />}
      </Layer>
      <BottomSheet visible={choosing} onDismiss={() => setChoosing(false)} title="Show">
        <Rows>
          <Row icon={filter ? 'albums-outline' : 'checkmark'} title="All lectures" onPress={() => pick(null)} />
          {courses.map((c) => (
            <Row key={c.id} icon={filter === c.id ? 'checkmark' : 'school-outline'} title={c.title || c.code} hint={c.code} onPress={() => pick(c.id)} />
          ))}
          {unsorted > 0 && <Row icon={filter === UNSORTED ? 'checkmark' : 'folder-open-outline'} title="Not in a course yet" hint={`${unsorted}`} onPress={() => pick(UNSORTED)} />}
        </Rows>
      </BottomSheet>
    </>
  );
}
