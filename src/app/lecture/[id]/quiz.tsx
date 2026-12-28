import React from 'react';
import { Layer, leaveLayer, Statement } from '@/components/layers';
import { lectureRef } from '@/components/lecture/lecture-card';
import { useLogPractice } from '@/components/lecture/use-log-practice';
import { withLecture } from '@/components/lecture/use-lecture';
import { QuizRunner } from '@/components/study/quiz-runner';
import { useLectures } from '@/context/lectures-context';
import { useSchoolWords } from '@/context/school-words-context';

export default withLecture(function LectureQuizScreen({ lecture }) {
  const words = useSchoolWords();
  const { updateLecture } = useLectures();
  const log = useLogPractice(lecture);
  const leave = () => leaveLayer(`/lecture/${lecture.id}`);
  const { questions } = lecture.analysis;

  if (!questions.length) {
    return (
      <Layer focus leave="close" onLeave={leave}>
        <Statement>{`No questions for this ${words.lecture} yet`}</Statement>
      </Layer>
    );
  }
  return (
    <QuizRunner
      questions={questions}
      refId={lectureRef(lecture)}
      onAnswer={log.answer}
      onLeave={leave}
      leaveLabel={`Back to the ${words.lecture}`}
      onFinish={(score, total) => {
        if (!lecture.quizBest || score > lecture.quizBest.score) updateLecture(lecture.id, { quizBest: { score, total } });
      }}
    />
  );
});
