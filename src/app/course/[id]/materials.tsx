import React from 'react';
import { withCourse } from '@/components/course/with-course';
import { Layer, Rows } from '@/components/layers';
import { MaterialCard } from '@/components/materials/material-card';
import { useMaterials } from '@/context/materials-context';
import { Button, Text } from '@/theme';
import { pickAndUploadMaterial } from '@/utils/pick-material';

export default withCourse(function CourseMaterialsScreen({ course }) {
  const { materials } = useMaterials();
  const list = materials.filter((m) => m.courseId === course.id).sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  const add = () => pickAndUploadMaterial(course.id);
  return (
    <Layer
      leave="back"
      leaveTo={`/course/${course.id}`}
      label={course.code}
      title="Materials"
      actions={list.length ? [{ icon: 'add', label: 'Upload a file', onPress: add }] : undefined}
      footer={list.length ? null : <Button label="Upload a file" onPress={add} block />}
    >
      {list.length ? (
        <Rows>
          {list.map((m) => (
            <MaterialCard key={m.id} m={m} showCourse={false} />
          ))}
        </Rows>
      ) : (
        <Text color="text-muted">Notes, slides or past questions. Zuri makes key ideas and practice from them.</Text>
      )}
    </Layer>
  );
});
