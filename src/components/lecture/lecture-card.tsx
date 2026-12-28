import React from 'react';
import { router, type Href } from 'expo-router';
import { Row, type RowProps } from '@/components/layers';
import { useSchoolWords } from '@/context/school-words-context';
import { useRecordingSync } from '@/hooks/use-recording-sync';
import type { Lecture } from '@/types/lecture';
import type { SchoolWords } from '@/utils/school-words';
import { formatLectureDate } from '@/utils/time';

/** What a report about this lecture's AI notes points to: its server id where there is one. */
export function lectureRef(l: Lecture): string {
  return l.serverId ?? l.classSessionId ?? l.id;
}

/** Its title. One Zuri hasn't named yet is stored as "CSC 301 lecture"; that follows the school's words too. */
export function lectureTitle(lecture: Lecture, words: SchoolWords): string {
  const title = lecture.analysis?.title ?? `${lecture.courseCode} lecture`;
  return title === `${lecture.courseCode} lecture` ? `${lecture.courseCode} ${words.lecture}` : title;
}

/** Only what the student has to know: nothing at all once the notes are ready and synced. */
function statusLine(lecture: Lecture, sync: ReturnType<typeof useRecordingSync>): { text: string; tone: RowProps['hintTone'] } | null {
  if (lecture.status === 'failed') return { text: 'Needs attention', tone: 'danger' };
  if (lecture.status === 'waiting') return { text: 'Waiting for internet', tone: 'text-muted' };
  if (lecture.status === 'uploading') return { text: `Uploading ${Math.round(Number(lecture.progress ?? 0) * 100)}%`, tone: 'warning' };
  if (lecture.status === 'processing') return { text: 'Making notes', tone: 'warning' };
  if (sync.state === 'uploading') return { text: `Syncing ${Math.round(sync.fraction * 100)}%`, tone: 'text-muted' };
  return null;
}

/** One lecture in a list: its name, and when, or what's happening to it. */
export function LectureCard({ lecture, showCourse = true }: { lecture: Lecture; showCourse?: boolean }) {
  const words = useSchoolWords();
  const status = statusLine(lecture, useRecordingSync(lecture));
  return (
    <Row
      icon={lecture.status === 'failed' ? 'alert-circle-outline' : lecture.status === 'ready' ? 'mic-outline' : 'time-outline'}
      title={lectureTitle(lecture, words)}
      hint={[showCourse && lecture.courseCode, status?.text ?? formatLectureDate(lecture.createdAt)].filter(Boolean).join(' · ')}
      hintTone={status?.tone}
      onPress={() => router.push(`/lecture/${lecture.id}` as Href)}
      accessibilityLabel={`${lectureTitle(lecture, words)}, ${lecture.courseCode} ${words.lecture}, ${formatLectureDate(lecture.createdAt)}${status ? `, ${status.text}` : ''}`}
    />
  );
}
