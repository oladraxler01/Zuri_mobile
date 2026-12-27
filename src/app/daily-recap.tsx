import React from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, Mark, Row, Rows, Statement } from '@/components/layers';
import { useLectures } from '@/context/lectures-context';
import { useSchoolWords } from '@/context/school-words-context';
import { Button, Text } from '@/theme';
import { buildDailyRecap, formatDueDate } from '@/utils/daily-recap';
import { localDateKey } from '@/utils/planner';

/**
 * One day's classes, recorded in person or taken online, and what lecturers asked for.
 * Opened from "Your week" or the evening "Your day in class" notification
 * (?date=YYYY-MM-DD, today if missing).
 */
export default function DailyRecapScreen() {
  const words = useSchoolWords();
  const params = useLocalSearchParams<{ date?: string }>();
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : localDateKey(new Date());
  const { lectures } = useLectures();
  const recap = buildDailyRecap(lectures, date);
  const day = new Date(`${date}T00:00:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });

  if (!recap.classes.length) {
    return (
      <Layer focus leave="back" label={day} footer={<Button label="Record a class" onPress={() => router.push({ pathname: '/lecture-recording', params: { quick: '1' } } as unknown as Href)} block />}>
        <Mark icon={recap.pending ? 'time-outline' : 'mic-outline'} />
        <Statement>{recap.pending ? 'Your notes are being made' : 'No class notes yet'}</Statement>
        <Text variant="title-2" color="text-muted">
          Record a class and what you covered shows here.
        </Text>
      </Layer>
    );
  }

  return (
    <Layer leave="back" label={day} title="What you covered">
      <Rows>
        {recap.classes.map((c) => {
          const ideas = lectures.find((l) => l.id === c.lectureId)?.analysis?.concepts.length;
          return (
            <Row
              key={c.lectureId}
              icon={c.online ? 'videocam-outline' : 'mic-outline'}
              title={c.title}
              hint={`${c.courseCode} · ${c.time}`}
              onPress={() => router.push(`/lecture/${c.lectureId}${ideas ? '/ideas' : ''}` as Href)}
            />
          );
        })}
      </Rows>
      {recap.pending > 0 && <Text color="text-muted">{`${recap.pending} still being made.`}</Text>}
      {recap.todos.length > 0 && (
        <Rows>
          <Text variant="headline" accessibilityRole="header">{`Asked by your ${words.teacher}`}</Text>
          {recap.todos.map((t, i) => (
            <Row
              key={`${t.lectureId}-${i}`}
              icon="checkbox-outline"
              title={t.text}
              hint={[t.courseCode, t.dueDate && `due ${formatDueDate(t.dueDate)}`].filter(Boolean).join(' · ')}
              onPress={() => router.push(`/lecture/${t.lectureId}` as Href)}
            />
          ))}
        </Rows>
      )}
    </Layer>
  );
}
