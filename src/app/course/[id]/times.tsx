import React, { useState } from 'react';
import { ClassEditorSheet } from '@/components/academic/class-editor-sheet';
import { withCourse } from '@/components/course/with-course';
import { Layer, Row, Rows } from '@/components/layers';
import { useAcademic, type TimetableSlot } from '@/context/academic-context';
import { Button, Text } from '@/theme';
import { shortTime } from '@/utils/time';

const DAYS: Record<TimetableSlot['day'], string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };
const ORDER = Object.keys(DAYS);

/** When and where the class holds. Tap one to change it. */
export default withCourse(function ClassTimesScreen({ course }) {
  const { state } = useAcademic();
  const [editing, setEditing] = useState<TimetableSlot | 'new' | null>(null);
  const slots = state.timetable.filter((s) => s.courseId === course.id).sort((a, b) => ORDER.indexOf(a.day) - ORDER.indexOf(b.day));
  const slot = editing === 'new' || !editing ? undefined : editing;
  return (
    <>
      <Layer
        leave="back"
        leaveTo={`/course/${course.id}`}
        label={course.code}
        title="Class times"
        actions={slots.length ? [{ icon: 'add', label: 'Add a class time', onPress: () => setEditing('new') }] : undefined}
        footer={slots.length ? null : <Button label="Add a class time" onPress={() => setEditing('new')} block />}
      >
        {slots.length ? (
          <Rows>
            {slots.map((s) => (
              <Row
                key={s.id}
                icon={s.meetingUrl ? 'videocam-outline' : 'calendar-outline'}
                title={DAYS[s.day]}
                hint={[`${shortTime(s.startTime)} to ${shortTime(s.endTime)}`, s.venue || (s.meetingUrl && 'Online')].filter(Boolean).join(' · ')}
                onPress={() => setEditing(s)}
              />
            ))}
          </Rows>
        ) : (
          <Text color="text-muted">Add when it holds and Zuri reminds you before each class.</Text>
        )}
      </Layer>
      <ClassEditorSheet visible={!!editing} onClose={() => setEditing(null)} slot={slot} defaultCourseId={course.id} defaultDay={slot?.day ?? 'Mon'} />
    </>
  );
});
