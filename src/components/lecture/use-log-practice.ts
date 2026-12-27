import { useProgress } from '@/context/progress-context';
import type { Lecture, LectureAnalysis, LectureQuestion } from '@/types/lecture';
import { conceptForQuestion } from '@/utils/mastery';

/** Every answer counts towards what the student knows. */
export function useLogPractice(lecture: Lecture & { analysis: LectureAnalysis }) {
  const progress = useProgress();
  const log = (type: 'quiz-answer' | 'flashcard', q: LectureQuestion, correct: boolean) =>
    progress.log({
      type,
      courseId: lecture.courseId,
      courseCode: lecture.courseCode,
      concept: conceptForQuestion(q, lecture.analysis.concepts),
      correct,
      sourceId: lecture.id,
      sourceKind: 'lecture',
    });
  return {
    answer: (q: LectureQuestion, correct: boolean) => log('quiz-answer', q, correct),
    card: (c: { question: string; answer: string }, knew: boolean) =>
      log('flashcard', { id: '', question: c.question, options: [c.answer], correctIndex: 0, explanation: '' }, knew),
  };
}
