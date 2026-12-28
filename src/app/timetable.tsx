import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { ClassEditorSheet } from '@/components/academic/class-editor-sheet';
import { Layer, Mark, Row, Rows, TextLink } from '@/components/layers';
import { useAcademic, type TimetableSlot } from '@/context/academic-context';
import { useSendCopy } from '@/hooks/use-send-copy';
import { Button, Text } from '@/theme';
import { DAY_NAMES, parseTimeOfDay, shortTime } from '@/utils/time';
import { findClashes } from '@/utils/timetable-import';

/** Every class in the week. Tap one to change its day, time or venue; nothing else is touched. */
export default function TimetableScreen() {
  const { state } = useAcademic();
  const sendCopy = useSendCopy();
  const [editing, setEditing] = useState<TimetableSlot | 'new' | null>(null);
  const clashing = new Set(findClashes(state.timetable).flatMap(([a, b]) => [a.id, b.id]));
  const slotsOn = (d: TimetableSlot['day']) =>
    state.timetable.filter((s) => s.day === d).sort((a, b) => parseTimeOfDay(a.startTime) - parseTimeOfDay(b.startTime));
  const days = (Object.keys(DAY_NAMES) as TimetableSlot['day'][]).filter((d) => slotsOn(d).length);
  const empty = !days.length;
  const importOne = () => router.push('/onboarding/student-timetable' as Href);

  return (
    <>
      <Layer
        leave="back"
        leaveTo="/(tabs)/plan"
        title="Your timetable"
        actions={empty ? undefined : [{ icon: 'add', label: 'Add a class', onPress: () => setEditing('new') }]}
        footer={
          empty ? (
            <>
              <Button label="Add a class" onPress={() => setEditing('new')} block />
              <Button variant="secondary" label="Use a photo or PDF" onPress={importOne} block />
            </>
          ) : null
        }
      >
        {empty ? (
          <>
            <Mark icon="calendar-outline" />
            <Text variant="title-2">No classes yet</Text>
            <Text color="text-muted">Add when each one holds and Zuri will remind you.</Text>
          </>
        ) : (
          <>
            <Text color="text-muted">Tap a class to change its day, time or venue.</Text>
            {days.map((d) => (
              <Rows key={d}>
                <Text variant="footnote" color="text-muted" accessibilityRole="header">
                  {DAY_NAMES[d]}
                </Text>
                {slotsOn(d).map((s) => (
                  <Row
                    key={s.id}
                    icon={clashing.has(s.id) ? 'alert-circle-outline' : 'calendar-outline'}
                    title={state.courses.find((c) => c.id === s.courseId)?.title || s.courseCode}
                    hint={[`${shortTime(s.startTime)} to ${shortTime(s.endTime)}`, s.venue, clashing.has(s.id) && 'clashes with another class'].filter(Boolean).join(' · ')}
                    hintTone={clashing.has(s.id) ? 'danger' : 'text-muted'}
                    onPress={() => setEditing(s)}
                  />
                ))}
              </Rows>
            ))}
            {sendCopy && <TextLink label="Send it all to classmates" onPress={sendCopy.everything} />}
            <TextLink label="Import a new timetable" onPress={importOne} />
          </>
        )}
      </Layer>
      <ClassEditorSheet visible={!!editing} onClose={() => setEditing(null)} slot={editing === 'new' || !editing ? undefined : editing} />
    </>
  );
}
