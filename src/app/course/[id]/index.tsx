import React from 'react';
import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { CourseFormSheet } from '@/components/course/course-form-sheet';
import { withCourse } from '@/components/course/with-course';
import { Layer, leaveLayer, Row, Rows, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { useClassmates } from '@/hooks/use-classmates';
import { useMastery } from '@/hooks/use-mastery';
import { useSendCopy } from '@/hooks/use-send-copy';
import { askFirst } from '@/services/ask-first';
import { BottomSheet, Button } from '@/theme';
import { DAY_NAMES, shortTime } from '@/utils/time';

/** Older links name a tab: each one is its own layer now. */
const TAB_LAYER: Record<string, string> = { schedule: 'times', lectures: 'lectures', materials: 'materials', assessments: 'deadlines', topics: 'topics', activity: 'activity' };

const WEEK = Object.keys(DAY_NAMES);

const count = (n: number, one: string, none: string) => (n ? `${n} ${one}${n === 1 ? '' : 's'}` : none);

/** One course: where to go in it, and recording today's class. */
export default withCourse(function CourseScreen({ course }) {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const { state, removeCourse } = useAcademic();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { assessments } = usePlanner();
  const topics = useMastery(course.id);
  const classmates = useClassmates();
  const sendCopy = useSendCopy();
  const [sheet, setSheet] = useSheet<'more' | 'edit'>();

  const layer = tab ? TAB_LAYER[tab] : undefined;
  if (layer) return <Redirect href={`/course/${course.id}/${layer}` as Href} />;

  const open = (to: string) => router.push(`/course/${course.id}/${to}` as Href);
  const leave = (href: unknown) => {
    setSheet(null);
    router.push(href as Href);
  };
  const due = assessments.filter((a) => a.courseId === course.id && a.status !== 'done').length;
  const weak = topics.filter((t) => t.level === 'weak').length;
  const times = state.timetable.filter((s) => s.courseId === course.id).sort((a, b) => WEEK.indexOf(a.day) - WEEK.indexOf(b.day));
  const named = !!course.title && course.title !== course.code;

  const remove = () => {
    setSheet(null);
    askFirst(`Remove ${course.code}?`, 'Its class times and reminders go too. Your recordings and files stay.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          removeCourse(course.id);
          leaveLayer('/(tabs)/explore');
        },
      },
    ]);
  };

  return (
    <>
      <Layer
        leave="back"
        leaveTo="/(tabs)/explore"
        label={named ? course.code : undefined}
        title={named ? course.title : course.code}
        footer={
          <>
            <Button
              label="Record this class"
              onPress={() => router.push({ pathname: '/lecture-recording', params: { courseId: course.id, courseCode: course.code, courseTitle: course.title } } as unknown as Href)}
              block
            />
            <TextLink center label="More" onPress={() => setSheet('more')} />
          </>
        }
      >
        <Rows>
          {!named && <Row icon="create-outline" title="Add the course name" onPress={() => setSheet('edit')} />}
          <Row icon="time-outline" title="Class times" hint={times.map((s) => `${s.day} ${shortTime(s.startTime)}`).join(', ') || 'Not set yet'} onPress={() => open('times')} />
          <Row icon="mic-outline" title="Lectures" hint={count(lectures.filter((l) => l.courseId === course.id).length, 'recording', 'None yet')} onPress={() => open('lectures')} />
          <Row icon="document-text-outline" title="Materials" hint={count(materials.filter((m) => m.courseId === course.id).length, 'file', 'None yet')} onPress={() => open('materials')} />
          <Row icon="calendar-outline" title="Deadlines" hint={due ? `${due} coming up` : 'Nothing due'} onPress={() => open('deadlines')} />
          <Row icon="flash-outline" title="What I know" hint={weak ? count(weak, 'topic', '') + ' to work on' : count(topics.length, 'topic', 'Nothing tested yet')} onPress={() => open('topics')} />
        </Rows>
      </Layer>

      <BottomSheet visible={sheet === 'more'} onDismiss={() => setSheet(null)} title={course.code}>
        <Rows>
          <Row icon="sparkles-outline" title="Ask about this course" onPress={() => leave({ pathname: '/ask', params: { courseId: course.id } })} />
          <Row icon="pulse-outline" title="Activity" onPress={() => leave(`/course/${course.id}/activity`)} />
          {classmates && <Row icon="people-outline" title="Missed a class? Ask classmates" onPress={() => leave({ pathname: '/classmates/new', params: { courseId: course.id } })} />}
          {sendCopy && (
            <Row
              icon="share-outline"
              title="Send it to classmates"
              hint="Class times and deadlines, no typing"
              onPress={() => {
                setSheet(null);
                sendCopy.course(course.id, course.code);
              }}
            />
          )}
          <Row icon="create-outline" title="Name and lecturer" hint={course.lecturer} onPress={() => setSheet('edit')} />
          <Row icon="trash-outline" title="Remove this course" onPress={remove} />
        </Rows>
      </BottomSheet>
      {sheet === 'edit' && <CourseFormSheet course={course} onClose={() => setSheet(null)} />}
    </>
  );
});
