import React from 'react';
import { router, type Href } from 'expo-router';
import { withCourse } from '@/components/course/with-course';
import { Layer, Rows } from '@/components/layers';
import { LectureCard } from '@/components/lecture/lecture-card';
import { useLectures } from '@/context/lectures-context';
import { Button, Text } from '@/theme';

export default withCourse(function CourseLecturesScreen({ course }) {
  const { lectures } = useLectures();
  const list = lectures.filter((l) => l.courseId === course.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const record = () => router.push({ pathname: '/lecture-recording', params: { courseId: course.id, courseCode: course.code, courseTitle: course.title } } as unknown as Href);
  return (
    <Layer leave="back" leaveTo={`/course/${course.id}`} label={course.code} title="Lectures" footer={list.length ? null : <Button label="Record a class" onPress={record} block />}>
      {list.length ? (
        <Rows>
          {list.map((l) => (
            <LectureCard key={l.id} lecture={l} showCourse={false} />
          ))}
        </Rows>
      ) : (
        <Text color="text-muted">Record a class and its notes will be here.</Text>
      )}
    </Layer>
  );
});
