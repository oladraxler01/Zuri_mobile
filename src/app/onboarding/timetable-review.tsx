import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ClassEditorSheet } from '@/components/academic/class-editor-sheet';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useAcademic, type TimetableSlot } from '@/context/academic-context';
import { Button, Text } from '@/theme';
import { SETUP_STEPS, useFinishSetup } from '@/hooks/use-finish-setup';
import { parseTimeOfDay, shortTime } from '@/utils/time';
import { findClashes } from '@/utils/timetable-import';

const DAYS: Record<TimetableSlot['day'], string> = { Mon: 'Monday', Tue: 'Tuesday', Wed: 'Wednesday', Thu: 'Thursday', Fri: 'Friday', Sat: 'Saturday', Sun: 'Sunday' };

/** Is this right? One line per day; a day opens its classes; a class opens to be fixed. */
export default function TimetableReviewScreen() {
  const { setup, message } = useLocalSearchParams<{ setup?: string; message?: string }>();
  const { state } = useAcademic();
  const finishSetup = useFinishSetup();
  const [day, setDay] = useState<TimetableSlot['day'] | null>(null);
  const [editing, setEditing] = useState<TimetableSlot | 'new' | null>(null);
  const step = setup ? { at: 4, of: SETUP_STEPS } : undefined;
  const back = () => leaveLayer('/onboarding/student-timetable');
  const done = () => (setup ? finishSetup() : router.replace('/(tabs)' as Href));

  const clashes = findClashes(state.timetable);
  const clashing = new Set(clashes.flatMap(([a, b]) => [a.id, b.id]));
  const slotsOn = (d: TimetableSlot['day']) => state.timetable.filter((s) => s.day === d).sort((a, b) => parseTimeOfDay(a.startTime) - parseTimeOfDay(b.startTime));
  const days = (Object.keys(DAYS) as TimetableSlot['day'][]).filter((d) => slotsOn(d).length);
  const missing = state.courses.filter((c) => !state.timetable.some((s) => s.courseId === c.id));

  const editor = (
    <ClassEditorSheet visible={!!editing} onClose={() => setEditing(null)} slot={editing === 'new' || !editing ? undefined : editing} defaultDay={day ?? 'Mon'} />
  );

  if (day) {
    return (
      <>
        <Layer
          leave="back"
          onLeave={() => setDay(null)}
          title={DAYS[day]}
          actions={[{ icon: 'add', label: 'Add a class', onPress: () => setEditing('new') }]}
          footer={<Button label="Done" onPress={() => setDay(null)} block />}
        >
          <Rows>
            {slotsOn(day).map((s) => (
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
          {!slotsOn(day).length && <Text color="text-muted">No classes on this day.</Text>}
        </Layer>
        {editor}
      </>
    );
  }

  if (!days.length) {
    return (
      <>
        <Layer
          focus
          leave="back"
          onLeave={back}
          step={step}
          footer={
            <>
              <Button label="Add a class" onPress={() => setEditing('new')} block />
              <Button variant="secondary" label="Use a photo or PDF" onPress={back} block />
              {!!setup && <TextLink center label="Do this later" onPress={done} />}
            </>
          }
        >
          <Mark icon="calendar-outline" />
          <Statement>No classes yet</Statement>
          <Text color="text-muted">
            Add when each one holds and Zuri will show what’s next.
          </Text>
        </Layer>
        {editor}
      </>
    );
  }

  return (
    <>
      <Layer
        leave="back"
        onLeave={back}
        step={step}
        title="Is this right?"
        actions={[{ icon: 'add', label: 'Add a class', onPress: () => setEditing('new') }]}
        footer={
          <>
            <Button label="Looks right" onPress={done} block />
            <TextLink center label="Use a different timetable" onPress={() => router.replace({ pathname: '/onboarding/student-timetable', params: setup ? { setup } : {} } as unknown as Href)} />
          </>
        }
      >
        {!!message && <Text color="text-muted">{message}</Text>}
        {clashes.length > 0 && <Text color="danger">{clashes.map(([a, b]) => `${a.courseCode} and ${b.courseCode} are at the same time on ${DAYS[a.day]}.`).join(' ')}</Text>}
        <Rows>
          {days.map((d) => {
            const list = slotsOn(d);
            return <Row key={d} icon="calendar-outline" title={DAYS[d]} hint={`${list.length} ${list.length === 1 ? 'class' : 'classes'}`} onPress={() => setDay(d)} />;
          })}
        </Rows>
        {missing.length > 0 && <Text color="text-muted">{`No class time yet for ${missing.map((c) => c.code).join(', ')}. You can add it later.`}</Text>}
      </Layer>
      {editor}
    </>
  );
}
