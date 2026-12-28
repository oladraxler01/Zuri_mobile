import React, { useEffect, useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { ClassChangeCard } from '@/components/academic/class-change';
import { Layer, leaveLayer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { lectureTitle } from '@/components/lecture/lecture-card';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useSchoolWords } from '@/context/school-words-context';
import { useFlag } from '@/services/feature-flags';
import { BottomSheet, Button, Text } from '@/theme';
import { meetingPlatform, openMeeting } from '@/utils/meeting-link';
import { describeStart, nextOccurrence, shortTime, upcomingClasses } from '@/utils/time';

/** The next class: when, where, and what it follows on from. */
export default function NextClassScreen() {
  const words = useSchoolWords();
  const params = useLocalSearchParams<{ slotId?: string }>();
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const reminders = useFlag('proactive_worker');
  const [changing, setChanging] = useState(false);

  // Every 30 s, so the countdown stays right.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const slot = state.timetable.find((s) => s.id === params.slotId) ?? upcomingClasses(state.timetable, now)[0]?.slot;
  if (!slot) {
    return (
      <Layer focus leave="back" footer={<Button label="Add timetable" onPress={() => router.replace('/onboarding/student-timetable' as Href)} block />}>
        <Statement>No classes yet</Statement>
        <Text color="text-muted">
          Add your timetable and Zuri will show what’s next.
        </Text>
      </Layer>
    );
  }

  const occ = nextOccurrence(slot, now);
  const course = state.courses.find((c) => c.id === slot.courseId);
  const last = lectures.filter((l) => l.courseId === slot.courseId && l.status === 'ready' && l.analysis).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const gap = last?.analysis?.knowledgeGap;
  const online = slot.meetingUrl;
  // Only the server's own reminders can follow a one-off change.
  const canChange = reminders && !!slot.serverId;

  return (
    <>
      <Layer
        leave="back"
        onLeave={() => leaveLayer('/(tabs)')}
        label={slot.courseCode}
        footer={
          <>
            <Button
              label={occ.inProgress ? 'Start class' : 'Record this class'}
              onPress={() => router.push({ pathname: '/lecture-recording', params: { courseId: course?.id ?? '', courseCode: slot.courseCode, courseTitle: course?.title ?? '' } } as unknown as Href)}
              block
            />
            {!!online && <Button variant="secondary" icon="videocam-outline" label={`Join on ${meetingPlatform(online)}`} onPress={() => openMeeting(online)} block />}
          </>
        }
      >
        <Text color="text-muted">{[describeStart(occ, now), slot.venue].filter(Boolean).join(' · ')}</Text>
        <Statement>{course?.title || slot.courseCode}</Statement>
        <Text color="text-muted">{`${shortTime(slot.startTime)} to ${shortTime(slot.endTime)}`}</Text>
        {last && (
          <Rows>
            <Row icon="flash-outline" title="Refresh my memory" hint={`Last time: ${lectureTitle(last, words)}`} onPress={() => router.push(`/lecture/${last.id}/ideas` as Href)} />
            {gap && <Row icon="alert-circle-outline" title={gap.concept} hint="Worth another look before class" onPress={() => router.push({ pathname: '/study/session', params: { courseId: slot.courseId, concept: gap.concept } } as unknown as Href)} />}
            {!!last.analysis?.questions.length && <Row icon="checkmark-circle-outline" title="Quick quiz" onPress={() => router.push(`/lecture/${last.id}/quiz` as Href)} />}
          </Rows>
        )}
        {canChange && <TextLink label="Cancelled or moved?" onPress={() => setChanging(true)} />}
      </Layer>
      <BottomSheet visible={changing} onDismiss={() => setChanging(false)} title="Cancelled or moved?" primary={{ label: 'Done', onPress: () => setChanging(false) }}>
        <ClassChangeCard slot={slot} course={course} date={occ.start} />
      </BottomSheet>
    </>
  );
}
