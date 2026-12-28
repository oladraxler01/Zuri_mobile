import React from 'react';
import { router, type Href } from 'expo-router';
import { withCourse } from '@/components/course/with-course';
import { Layer, Rows } from '@/components/layers';
import { DueRow } from '@/components/planner/day-rows';
import { usePlanner } from '@/context/planner-context';
import { Button, Text } from '@/theme';

export default withCourse(function CourseDeadlinesScreen({ course }) {
  const { assessments } = usePlanner();
  const list = assessments
    .filter((a) => a.courseId === course.id)
    .sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.dueAt.localeCompare(b.dueAt));
  const add = () => router.push({ pathname: '/assessment/edit', params: { courseId: course.id } } as unknown as Href);
  return (
    <Layer
      leave="back"
      leaveTo={`/course/${course.id}`}
      label={course.code}
      title="Deadlines"
      actions={list.length ? [{ icon: 'add', label: 'Add a deadline', onPress: add }] : undefined}
      footer={list.length ? null : <Button label="Add a deadline" onPress={add} block />}
    >
      {list.length ? (
        <Rows>
          {list.map((a) => (
            <DueRow key={a.id} item={a} />
          ))}
        </Rows>
      ) : (
        <Text color="text-muted">Nothing due. Add an assignment, test or exam and Zuri plans around it.</Text>
      )}
    </Layer>
  );
});
