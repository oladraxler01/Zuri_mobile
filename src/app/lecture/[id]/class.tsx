import React from 'react';
import { Layer } from '@/components/layers';
import { ClassTab } from '@/components/lecture/class-tab';
import { withLecture } from '@/components/lecture/use-lecture';
import { RoleGate } from '@/components/role-gate';

/** For the lecturer who recorded it: what the class sees. */
export default withLecture(function LectureClassScreen({ lecture }) {
  return (
    <RoleGate role="lecturer">
      <Layer leave="back" leaveTo={`/lecture/${lecture.id}`} label={lecture.courseCode} title="Class">
        <ClassTab lecture={lecture} courseId={lecture.courseId} />
      </Layer>
    </RoleGate>
  );
});
