import React from 'react';
import { leaveLayer } from '@/components/layers';
import { lectureRef } from '@/components/lecture/lecture-card';
import { useLogPractice } from '@/components/lecture/use-log-practice';
import { withLecture } from '@/components/lecture/use-lecture';
import { CardRunner } from '@/components/study/card-runner';

export default withLecture(function LectureCardsScreen({ lecture }) {
  const log = useLogPractice(lecture);
  return <CardRunner cards={lecture.analysis.flashcards} refId={lectureRef(lecture)} onCard={log.card} onLeave={() => leaveLayer(`/lecture/${lecture.id}`)} />;
});
