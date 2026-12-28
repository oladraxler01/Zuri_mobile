import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { CourseFormSheet } from '@/components/course/course-form-sheet';
import { Layer, Mark, Row, Rows } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { useSendCopy } from '@/hooks/use-send-copy';
import { Button, Text } from '@/theme';

/** Courses: names only. Everything about a course is inside it. */
export default function CoursesScreen() {
  const { state } = useAcademic();
  const sendCopy = useSendCopy();
  const [adding, setAdding] = useState(false);
  const open = (id: string) => router.push(`/course/${id}` as Href);
  const empty = !state.courses.length;

  return (
    <>
      <Layer
        bottomEdge={false}
        title="Courses"
        actions={
          empty
            ? undefined
            : [
                ...(sendCopy ? [{ icon: 'share-outline' as const, label: 'Send my courses and times to classmates', onPress: sendCopy.everything }] : []),
                { icon: 'add', label: 'Add a course', onPress: () => setAdding(true) },
              ]
        }
        footer={empty ? <Button label="Add a course" onPress={() => setAdding(true)} block /> : null}
      >
        {empty ? (
          <>
            <Mark icon="school-outline" />
            <Text variant="title-2">Add your first course</Text>
            <Text color="text-muted">Its classes, notes and practice will live there.</Text>
          </>
        ) : (
          <Rows>
            {state.courses.map((c) => {
              const named = !!c.title && c.title !== c.code;
              return <Row key={c.id} icon="school-outline" title={named ? c.title : c.code} hint={named ? c.code : 'Open it to add its name'} onPress={() => open(c.id)} />;
            })}
          </Rows>
        )}
      </Layer>
      {adding && <CourseFormSheet onClose={() => setAdding(false)} onAdded={open} />}
    </>
  );
}
