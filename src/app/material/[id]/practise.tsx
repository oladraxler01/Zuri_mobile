import React, { useRef, useState } from 'react';
import { AIQuotaNote } from '@/components/ai-quota-note';
import { Layer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { withMaterial, type ReadMaterial } from '@/components/materials/with-material';
import { ReportAnswer } from '@/components/report-answer';
import { CardRunner } from '@/components/study/card-runner';
import { QuizRunner } from '@/components/study/quiz-runner';
import { useMaterials } from '@/context/materials-context';
import { useProgress } from '@/context/progress-context';
import { useSchoolWords } from '@/context/school-words-context';
import {
  generateMaterialExamQuestions,
  generateMaterialFlashcards,
  generateMaterialQuiz,
  saveDeckToServer,
  saveQuizToServer,
  submitQuizAttempt,
} from '@/services/ai-api';
import { Button, Text } from '@/theme';
import type { LectureQuestion } from '@/types/lecture';
import type { MaterialAnalysis } from '@/types/material';
import { conceptForQuestion } from '@/utils/mastery';
import { reword } from '@/utils/school-words';

type Mode = 'quiz' | 'cards' | 'exam';
const WRITING: Record<Mode, string> = { quiz: 'Writing your quiz', cards: 'Making your cards', exam: 'Writing exam questions' };

/** Three ways to practise one file. Each is made the first time it's opened, then kept. */
export default withMaterial(function MaterialPractiseScreen({ material: m }) {
  const words = useSchoolWords();
  const { getMaterial, updateMaterial } = useMaterials();
  const progress = useProgress();
  const [mode, setMode] = useState<Mode | null>(null);
  const [busy, setBusy] = useState<Mode | null>(null);
  const [failed, setFailed] = useState<{ mode: Mode; message: string } | null>(null);
  const [note, setNote] = useState('');
  /** Which one the student is still waiting for: closing the wait means don't open it. */
  const waiting = useRef<Mode | null>(null);
  const chosen = useRef(new Map<string, number>()); // question id → chosen option index
  const a = m.analysis;
  const title = a.title || 'Practice';
  // Saving to the account finishes later: read the file as it is then, not as it was.
  const latest = useRef(getMaterial);
  latest.current = getMaterial;
  const save = (patch: Partial<MaterialAnalysis>) => {
    const now = latest.current(m.id)?.analysis ?? a;
    updateMaterial(m.id, { analysis: { ...now, ...patch } });
  };
  const canMake = !!m.serverId && a.source === 'server';
  const has: Record<Mode, boolean> = { quiz: a.questions.length > 0, cards: !!a.flashcards?.length, exam: !!a.examQuestions?.length };

  const make = async (which: Mode) => {
    setFailed(null);
    setBusy(which);
    waiting.current = which;
    try {
      if (which === 'quiz') {
        const questions = await generateMaterialQuiz(m.serverId!);
        save({ questions, serverQuiz: undefined, lastAttempt: undefined });
        // Also keep it in the account, so it's marked there and counts towards progress.
        saveQuizToServer(`${title} – quiz`, m.serverId!, questions)
          .then((serverQuiz) => save({ questions, serverQuiz }))
          .catch((e) => console.warn('[practice] quiz not saved to the server', e));
      } else if (which === 'cards') {
        const flashcards = await generateMaterialFlashcards(m.serverId!);
        save({ flashcards });
        saveDeckToServer(`${title} – flashcards`, m.serverId!, flashcards)
          .then((serverDeckId) => save({ flashcards, serverDeckId }))
          .catch((e) => console.warn('[practice] deck not saved to the server', e));
      } else {
        save({ examQuestions: await generateMaterialExamQuestions(m.serverId!) });
      }
      if (waiting.current === which) setMode(which);
    } catch (e) {
      setFailed({ mode: which, message: e instanceof Error ? reword(e.message, words) : 'Something went wrong. Please try again.' });
    } finally {
      setBusy(null);
    }
  };

  const open = (which: Mode) => {
    setNote('');
    if (has[which]) setMode(which);
    else make(which);
  };

  /** The server marks it (POST /quizzes/:id/submit) and records it in the student's progress. */
  const finishQuiz = async () => {
    try {
      let quiz = a.serverQuiz;
      // Older quizzes were only on the phone.
      if (!quiz && m.serverId) {
        quiz = await saveQuizToServer(`${title} – quiz`, m.serverId, a.questions);
        save({ serverQuiz: quiz });
      }
      if (!quiz || quiz.questionIds.length !== a.questions.length) return;
      const ids = quiz.questionIds;
      const answers = a.questions.flatMap((q, i) => {
        const pick = chosen.current.get(q.id);
        return pick === undefined ? [] : [{ question_id: ids[i], answer: q.options[pick] }];
      });
      if (!answers.length) return;
      const graded = await submitQuizAttempt(quiz.id, answers);
      save({ lastAttempt: { score: graded.score, maxScore: graded.max_score, percentage: graded.percentage, at: new Date().toISOString() } });
    } catch (e) {
      setNote(`Your last score is on this phone but not in your account (${e instanceof Error ? e.message : 'try again later'}).`);
    } finally {
      chosen.current.clear();
    }
  };

  const log = (type: 'quiz-answer' | 'flashcard', q: LectureQuestion, correct: boolean) =>
    progress.log({ type, courseId: m.courseId, courseCode: m.courseCode, concept: conceptForQuestion(q, a.concepts), correct, sourceId: m.id, sourceKind: 'material' });

  if (busy) {
    return (
      <Layer focus leave="close" onLeave={() => {
          waiting.current = null;
          setBusy(null);
        }}>
        <Mark icon="time-outline" />
        <Statement>{WRITING[busy]}</Statement>
        <Text variant="title-2" color="text-muted">
          From this file. It takes a few seconds.
        </Text>
      </Layer>
    );
  }
  if (mode === 'quiz') {
    return (
      <QuizRunner
        questions={a.questions}
        refId={m.serverId}
        onLeave={() => setMode(null)}
        leaveLabel="Done"
        onFinish={finishQuiz}
        onAnswer={(q, correct, pick) => {
          chosen.current.set(q.id, pick);
          log('quiz-answer', q, correct);
        }}
      />
    );
  }
  if (mode === 'cards') {
    return (
      <CardRunner
        cards={a.flashcards!.map((c) => ({ question: c.front, answer: c.back }))}
        refId={m.serverId}
        onLeave={() => setMode(null)}
        onCard={(c, knew) => log('flashcard', { id: '', question: c.question, options: [c.answer], correctIndex: 0, explanation: '' }, knew)}
      />
    );
  }
  if (mode === 'exam') return <ExamRunner questions={a.examQuestions!} refId={m.serverId} onLeave={() => setMode(null)} />;

  const last = a.lastAttempt;
  const later = canMake ? 'Zuri makes it when you open it' : 'Not available for this file';
  const row = (which: Mode, ready: string) => ({ hint: has[which] ? ready : later, onPress: has[which] || canMake ? () => open(which) : undefined });
  return (
    <Layer leave="back" leaveTo={`/material/${m.id}`} label={m.courseCode} title="How do you want to practise?">
      <Rows>
        <Row icon="checkmark-circle-outline" title="Quick quiz" {...row('quiz', `${a.questions.length} questions${last ? `, last time ${last.score} of ${last.maxScore}` : ''}`)} />
        <Row icon="albums-outline" title="Flashcards" {...row('cards', `${a.flashcards?.length} cards`)} />
        <Row icon="school-outline" title="Exam-style" {...row('exam', `${a.examQuestions?.length} questions to write out`)} />
      </Rows>
      {failed && (
        <>
          <Text color="danger">{failed.message}</Text>
          <TextLink label="Try again" onPress={() => make(failed.mode)} />
        </>
      )}
      {!!note && <Text color="text-muted">{note}</Text>}
      <AIQuotaNote align="left" />
    </Layer>
  );
});

/** Written questions: answer on paper, then see the model answer. */
function ExamRunner({ questions, refId, onLeave }: { questions: NonNullable<ReadMaterial['analysis']['examQuestions']>; refId?: string; onLeave: () => void }) {
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const q = questions[at];
  const last = at === questions.length - 1;
  return (
    <Layer
      leave="close"
      onLeave={onLeave}
      step={{ at: at + 1, of: questions.length }}
      footer={
        shown ? (
          <Button
            label={last ? 'Done' : 'Next question'}
            onPress={() => {
              if (last) return onLeave();
              setShown(false);
              setAt(at + 1);
            }}
            block
          />
        ) : (
          <Button label="Show the model answer" onPress={() => setShown(true)} block />
        )
      }
    >
      <Text variant="footnote" color="text-muted">
        {[q.marks > 0 && `${q.marks} marks`, q.topic].filter(Boolean).join(' · ')}
      </Text>
      <Text variant={shown ? 'headline' : 'title-1'} accessibilityRole="header">
        {q.question}
      </Text>
      {!shown && <Text color="text-muted">Write your answer on paper first, then compare.</Text>}
      {shown && (
        <>
          <Text>{q.modelAnswer || 'No model answer was given.'}</Text>
          {q.markingGuide.length > 0 && <Text variant="headline">What gets marks</Text>}
          {q.markingGuide.map((g, i) => (
            <Text key={i} color="text-muted">{`• ${g}`}</Text>
          ))}
          {/* The server has no "exam" surface; these are practice questions, so they go in as "quiz". */}
          <ReportAnswer key={at} text={[q.question, q.modelAnswer, ...q.markingGuide].filter(Boolean).join('\n')} surface="quiz" refId={refId} />
        </>
      )}
    </Layer>
  );
}
