import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { usePlanner, defaultSteps } from '@/context/planner-context';
import { Choices } from '@/components/ui/choices';
import { DateTimeField } from '@/components/ui/date-time-field';
import { useOfferReminders } from '@/hooks/use-offer-reminders';
import { ASSESSMENT_KINDS, type AssessmentKind } from '@/types/planner';
import { resolveTypedCourse } from '@/utils/course-match';
import { BottomSheet, Button, Text, TextField } from '@/theme';

const NEW = '__new__';

/** Add a new assignment/test/exam/project, or edit one (?id=). */
export default function EditAssessmentScreen() {
  const params = useLocalSearchParams<{ id?: string; courseId?: string; kind?: string }>();
  const { state, addCourse } = useAcademic();
  const { getAssessment, addAssessment, updateAssessment } = usePlanner();
  const existing = params.id ? getAssessment(params.id) : undefined;

  const defaultDue = () => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    d.setHours(23, 59, 0, 0);
    return d;
  };

  const [kind, setKind] = useState<AssessmentKind>(
    existing?.kind ?? (ASSESSMENT_KINDS.some((k) => k.key === params.kind) ? (params.kind as AssessmentKind) : 'assignment')
  );
  // The course to start on: the deadline's own, the one we came from, else the first.
  const preferredId = existing?.courseId ?? params.courseId;
  const hasCourse = (id?: string) => !!id && state.courses.some((c) => c.id === id);
  // null until the user taps a course, so courses that finish loading after the screen opens still get picked.
  const [chosenId, setChosenId] = useState<string | null>(null);
  const courseId = chosenId ?? (hasCourse(preferredId) ? preferredId! : existing ? NEW : (state.courses[0]?.id ?? NEW));
  // Typed course (BUG-029): "+ New course", or a deadline whose course was removed.
  const [newCode, setNewCode] = useState(existing && !hasCourse(existing.courseId) ? existing.courseCode : '');
  const [newTitle, setNewTitle] = useState('');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [due, setDue] = useState<Date>(existing ? new Date(existing.dueAt) : defaultDue());
  const [venue, setVenue] = useState(existing?.venue ?? '');
  const [weight, setWeight] = useState(existing?.weight ? String(existing.weight) : '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);

  const isTimed = kind === 'exam' || kind === 'test';

  const pickCourse = (id: string) => {
    setChosenId(id);
    setError('');
  };

  const offerReminders = useOfferReminders();
  const save = () => {
    const typed = courseId === NEW ? resolveTypedCourse(state.courses, newCode) : null;
    if (courseId === NEW ? !typed : !state.courses.some((c) => c.id === courseId)) return setError('Choose a course or type one.');
    if (!title.trim()) return setError('Give it a title.');
    // Only now add a typed course, so a failed save doesn't leave one behind.
    let course: { id: string; code: string } | undefined;
    if (typed) {
      course = {
        id: typed.existingId ?? addCourse({ code: typed.code, title: newTitle.trim() || typed.code, units: 3 }),
        code: typed.existingId ? state.courses.find((c) => c.id === typed.existingId)!.code : typed.code,
      };
    } else {
      course = state.courses.find((c) => c.id === courseId);
    }
    if (!course) return setError('Choose a course or type one.');
    const data = {
      kind,
      courseId: course.id,
      courseCode: course.code,
      title: title.trim(),
      dueAt: due.toISOString(),
      venue: isTimed ? venue.trim() || undefined : undefined,
      weight: weight ? Math.max(0, Math.min(100, parseInt(weight, 10) || 0)) || undefined : undefined,
      notes: notes.trim() || undefined,
    };
    if (existing) {
      updateAssessment(existing.id, {
        ...data,
        // Changing the type swaps in that type's checklist if none was ticked yet.
        steps: existing.kind !== kind && !existing.steps.some((s) => s.done) ? defaultSteps(kind) : existing.steps,
      });
      leaveLayer('/(tabs)/plan');
    } else {
      const id = addAssessment(data);
      offerReminders(`/assessment/${id}` as Href);
    }
  };

  const inDays = (n: number) => {
    const d = new Date(due);
    const now = new Date();
    d.setFullYear(now.getFullYear(), now.getMonth(), now.getDate() + n);
    return d;
  };
  const quick = [
    { key: 'tomorrow', label: 'Tomorrow', date: inDays(1) },
    { key: 'week', label: 'In a week', date: inDays(7) },
  ];
  const quickKey = quick.find((q) => q.date.toDateString() === due.toDateString())?.key ?? 'pick';
  const [picking, setPicking] = useState(!!existing);
  const leave = () => leaveLayer('/(tabs)/plan');

  return (
    <>
      <Layer
        leave="close"
        onLeave={leave}
        title={existing ? 'Edit' : 'What’s due?'}
        footer={
          <>
            {!!error && (
              <Text color="danger" accessibilityLiveRegion="polite">
                {error}
              </Text>
            )}
            <Button label={existing ? 'Save' : 'Add'} onPress={save} block />
            <TextLink center label={isTimed ? 'Type, venue, weight and notes' : 'Type, weight and notes'} onPress={() => setMore(true)} />
          </>
        }
      >
        <TextField
          label="Title"
          value={title}
          onChangeText={(t) => {
            setTitle(t);
            setError('');
          }}
          placeholder={isTimed ? 'e.g. Mid-semester exam' : 'e.g. Linked list assignment'}
        />
        <Choices label="Course" options={[...state.courses.map((c) => ({ key: c.id, label: c.code })), { key: NEW, label: 'Another course' }]} value={courseId} onChange={pickCourse} />
        {courseId === NEW && (
          <>
            <TextField
              label="Course code or name"
              value={newCode}
              onChangeText={(t) => {
                setChosenId(NEW);
                setNewCode(t);
                setError('');
              }}
              placeholder="e.g. CSC 101"
              autoCapitalize="characters"
              help="It goes into your courses too."
            />
            <TextField label="Course title (optional)" value={newTitle} onChangeText={setNewTitle} />
          </>
        )}
        <Choices
          label={isTimed ? 'When does it start?' : 'When is it due?'}
          options={[...quick, { key: 'pick', label: 'Pick a date' }]}
          value={picking ? 'pick' : quickKey}
          onChange={(k) => {
            const q = quick.find((x) => x.key === k);
            setPicking(!q);
            if (q) setDue(q.date);
          }}
        />
        {(picking || quickKey === 'pick') && <DateTimeField value={due} onChange={setDue} />}
      </Layer>

      <BottomSheet visible={more} onDismiss={() => setMore(false)} title="More details" primary={{ label: 'Done', onPress: () => setMore(false) }}>
        <Choices label="Type" options={ASSESSMENT_KINDS} value={kind} onChange={setKind} />
        {isTimed && <TextField label="Venue" value={venue} onChangeText={setVenue} placeholder="e.g. Auditorium 1" />}
        <TextField label="% of final grade" value={weight} onChangeText={(t) => setWeight(t.replace(/[^0-9]/g, '').slice(0, 3))} keyboardType="number-pad" placeholder="e.g. 15" />
        <TextField label="Notes" value={notes} onChangeText={setNotes} placeholder="Instructions, topics, where to submit" multiline />
      </BottomSheet>
    </>
  );
}
