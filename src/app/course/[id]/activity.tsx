import React from 'react';
import { ActivityList, activityFor } from '@/components/course/course-topics';
import { withCourse } from '@/components/course/with-course';
import { Layer } from '@/components/layers';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { useProgress } from '@/context/progress-context';

export default withCourse(function CourseActivityScreen({ course }) {
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { assessments } = usePlanner();
  const { events } = useProgress();
  return (
    <Layer leave="back" leaveTo={`/course/${course.id}`} label={course.code} title="Activity">
      <ActivityList items={activityFor({ lectures, materials, assessments, events }, course.id)} />
    </Layer>
  );
});
