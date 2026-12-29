import React from 'react';
import { Redirect, router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Row, Rows, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { CoursePickerSheet } from '@/components/lecture/course-picker-sheet';
import { lectureRef, lectureTitle } from '@/components/lecture/lecture-card';
import { FailedLayer, ReadyLayer, WaitingLayer, WorkingLayer } from '@/components/lecture/lecture-status';
import { LectureGone } from '@/components/lecture/use-lecture';
import { RecordingSyncRow } from '@/components/recording-sync';
import { ReportAnswer } from '@/components/report-answer';
import { ShareSheet, shareOptions } from '@/components/sharing/share-sheet';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useSchoolWords } from '@/context/school-words-context';
import { useSession } from '@/context/session-context';
import { useOpened } from '@/services/home-memory';
import { BottomSheet, Button, Text } from '@/theme';
import { formatDueDate } from '@/utils/daily-recap';
import { reword } from '@/utils/school-words';
import { formatDuration, formatLectureDate } from '@/utils/time';

/** Older links and saved notifications name a tab: each one is its own layer now. */
const TAB_LAYER: Record<string, string> = { transcript: 'transcript', notes: 'notes', questions: 'quiz', class: 'class' };

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** One lecture: four ways in, and one thing to do. */
export default function LectureScreen() {
  const words = useSchoolWords();
  const { id, tab, t } = useLocalSearchParams<{ id: string; tab?: string; t?: string }>();
  const { getLecture, loaded, updateLecture, retryProcessing, deleteLecture } = useLectures();
  const { state } = useAcademic();
  const { role } = useSession();
  const lecture = getLecture(id);
  const [sheet, setSheet] = useSheet<'more' | 'summary' | 'todos' | 'course' | 'share' | 'delete'>();
  const close = () => setSheet(null);
  useOpened('lecture', lecture?.id);

  if (!loaded) return <Layer leave="back" />;
  if (!lecture) return <LectureGone />;
  if (tab && TAB_LAYER[tab] && lecture.analysis) {
    return <Redirect href={{ pathname: `/lecture/[id]/${TAB_LAYER[tab]}`, params: t ? { id, t } : { id } } as unknown as Href} />;
  }

  const open = (layer: string) => router.push(`/lecture/${lecture.id}/${layer}` as Href);
  const teaching = role === 'lecturer';
  // Quick recordings start without a course (or its course was removed since).
  const sorted = !!lecture.courseId && (teaching || state.courses.some((c) => c.id === lecture.courseId));
  const code = sorted ? lecture.courseCode : 'Unsorted';
  const a = lecture.analysis;

  const confirm = (
    <ConfirmSheet
      visible={sheet === 'delete'}
      title={`Delete this ${words.lecture}?`}
      message="The recording, transcript and notes go from this phone and from Zuri. People you shared it with lose it too. You can’t get it back."
      confirmLabel="Delete"
      cancelLabel="Keep it"
      destructive
      onCancel={close}
      onConfirm={() => {
        close();
        leaveLayer('/lectures');
        deleteLecture(lecture.id);
      }}
    />
  );

  if (lecture.status === 'waiting') return <WaitingLayer lecture={lecture} />;
  if (lecture.status === 'uploading' || lecture.status === 'processing') return <WorkingLayer lecture={lecture} />;
  if (lecture.status === 'failed' || !a) {
    return (
      <>
        <FailedLayer lecture={lecture} onRetry={() => retryProcessing(lecture.id)} onDelete={() => setSheet('delete')} />
        {confirm}
      </>
    );
  }
  const seen = () => updateLecture(lecture.id, { seenAt: new Date().toISOString() });
  if (!lecture.seenAt) {
    return (
      <ReadyLayer
        lecture={lecture}
        onOpen={seen}
        onIdeas={() => {
          seen();
          open('ideas');
        }}
      />
    );
  }

  const practice = [a.questions.length && count(a.questions.length, 'question'), a.flashcards.length && count(a.flashcards.length, 'card')].filter(Boolean).join(', ');

  return (
    <>
      <Layer
        leave="back"
        leaveTo="/lectures"
        label={code}
        title={lectureTitle(lecture, words)}
        footer={
          <>
            <Button
              label={`Ask about this ${words.lecture}`}
              onPress={() => router.push({ pathname: '/ask', params: { lectureId: lecture.id, courseId: lecture.courseId ?? '' } } as unknown as Href)}
              block
            />
            <TextLink center label="More" onPress={() => setSheet('more')} />
          </>
        }
      >
        <Text variant="footnote" color="text-muted">
          {[formatLectureDate(lecture.createdAt), formatDuration(lecture.durationSeconds), lecture.classSessionId && 'Online class'].filter(Boolean).join(' · ')}
        </Text>
        <RecordingSyncRow lecture={lecture} />
        {a.source === 'sample' && <Text color="warning">This is example content. The server that makes notes isn’t connected in this build.</Text>}
        <Rows>
          {!sorted && !teaching && <Row icon="folder-open-outline" title={`Choose a ${words.course}`} hint={`So it shows with the rest of that ${words.course}`} onPress={() => setSheet('course')} />}
          {!!a.notesPending && (
            <Row icon="refresh-outline" title="Make the notes again" hint={reword(a.notesPending, words)} onPress={() => retryProcessing(lecture.id)} />
          )}
          {a.concepts.length > 0 && <Row icon="flash-outline" title="Key ideas" hint={count(a.concepts.length, 'idea')} onPress={() => open('ideas')} />}
          {!!a.todos?.length && <Row icon="checkbox-outline" title="To do" hint={count(a.todos.length, 'thing')} onPress={() => setSheet('todos')} />}
          {a.notes.length > 0 && <Row icon="document-text-outline" title="Notes" onPress={() => open('notes')} />}
          <Row icon="time-outline" title="Transcript" onPress={() => open('transcript')} />
          {!!practice && <Row icon="checkmark-circle-outline" title="Practise" hint={practice} onPress={() => open('practise')} />}
          {teaching && <Row icon="people-outline" title="Class" onPress={() => open('class')} />}
        </Rows>
        {!!a.summary && <TextLink label="What was it about?" onPress={() => setSheet('summary')} />}
      </Layer>

      <BottomSheet visible={sheet === 'summary'} onDismiss={close} title="In short" primary={{ label: 'OK', onPress: close }}>
        <Text>{a.summary}</Text>
        <ReportAnswer text={a.summary} surface="summary" refId={lectureRef(lecture)} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'todos'} onDismiss={close} title="To do from this class" primary={{ label: 'OK', onPress: close }}>
        <Rows>
          {a.todos?.map((td, i) => (
            <Row key={i} icon="checkbox-outline" title={td.text} hint={td.dueDate ? `Due ${formatDueDate(td.dueDate)}` : undefined} />
          ))}
        </Rows>
      </BottomSheet>
      <BottomSheet visible={sheet === 'more'} onDismiss={close} title={`This ${words.lecture}`}>
        <Rows>
          {shareOptions({ type: 'lecture', lecture }).length > 0 && <Row icon="share-outline" title="Share it" onPress={() => setSheet('share')} />}
          {!teaching && <Row icon="folder-open-outline" title={sorted ? `Move to another ${words.course}` : `Choose a ${words.course}`} onPress={() => setSheet('course')} />}
          <Row icon="trash-outline" title={`Delete ${words.lecture}`} onPress={() => setSheet('delete')} />
        </Rows>
      </BottomSheet>
      <ShareSheet visible={sheet === 'share'} onDismiss={close} source={{ type: 'lecture', lecture }} />
      <CoursePickerSheet
        visible={sheet === 'course'}
        courses={state.courses}
        currentId={sorted ? lecture.courseId : undefined}
        onPick={(c) => {
          updateLecture(lecture.id, { courseId: c.id, courseCode: c.code, courseTitle: c.title });
          close();
        }}
        onAddCourse={() => {
          close();
          router.push('/(tabs)/explore' as Href);
        }}
        onClose={close}
      />
      {confirm}
    </>
  );
}
