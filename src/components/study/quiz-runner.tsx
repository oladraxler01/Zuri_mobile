import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Layer, Mark, OneNumber, Row, Rows, Statement, TextLink } from '@/components/layers';
import { ReportAnswer } from '@/components/report-answer';
import { BottomSheet, Button, haptics, makeStyles, Text } from '@/theme';
import type { LectureQuestion } from '@/types/lecture';

/** The whole question as a reviewer needs to see it. */
export function questionText(q: LectureQuestion): string {
  return [q.question, ...q.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`), `Answer: ${q.options[q.correctIndex] ?? ''}`, q.explanation].join('\n');
}

/** A question and its options. One tap answers it. */
export function QuestionBody({ question, onPick }: { question: LectureQuestion; onPick: (index: number) => void }) {
  const styles = useStyles();
  return (
    <>
      <Text variant="title-1" accessibilityRole="header">
        {question.question}
      </Text>
      <View style={styles.options} accessibilityRole="radiogroup">
        {question.options.map((option, i) => (
          <Pressable
            key={`${i}-${option}`}
            onPress={() => {
              haptics.light();
              onPick(i);
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: false }}
            style={({ pressed }) => [styles.option, pressed && styles.pressed]}
          >
            <Text>{option}</Text>
          </Pressable>
        ))}
      </View>
    </>
  );
}

/** Right or not, the answer, and why. */
export function AnswerBody({ question, chosen, refId }: { question: LectureQuestion; chosen: number; refId?: string }) {
  const right = chosen === question.correctIndex;
  return (
    <>
      <Mark icon={right ? 'checkmark' : 'close'} tone={right ? 'calm' : 'problem'} />
      <Statement>{right ? 'Yes.' : 'Not quite.'}</Statement>
      <Text variant="title-2">{right ? question.options[chosen] : `It’s ${question.options[question.correctIndex]}`}</Text>
      {!!question.explanation && <Text color="text-muted">{question.explanation}</Text>}
      <ReportAnswer text={questionText(question)} surface="quiz" refId={refId} />
    </>
  );
}

export interface QuizRunnerProps {
  questions: LectureQuestion[];
  /** The lecture or material these came from, sent with a report. */
  refId?: string;
  onLeave: () => void;
  leaveLabel: string;
  onFinish: (score: number, total: number) => void;
  /** Called once per question, when it's answered. */
  onAnswer?: (question: LectureQuestion, correct: boolean, chosenIndex: number) => void;
}

/** A quiz: one question on the screen, then its answer, then the score. */
export function QuizRunner({ questions, refId, onLeave, leaveLabel, onFinish, onAnswer }: QuizRunnerProps) {
  const [answers, setAnswers] = useState<number[]>([]);
  /** Showing the answer to the last one answered. */
  const [reviewing, setReviewing] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const total = questions.length;

  if (answers.length === total && !reviewing) {
    const missed = questions.map((q, i) => ({ q, i })).filter(({ q, i }) => answers[i] !== q.correctIndex);
    const score = total - missed.length;
    return (
      <>
        <Layer
          leave="close"
          onLeave={onLeave}
          footer={
            <>
              <Button label={leaveLabel} onPress={onLeave} block />
              <TextLink center label="Do it again" onPress={() => setAnswers([])} />
            </>
          }
        >
          <OneNumber value={`${score} of ${total}`} label="right" />
          {missed.length > 0 && (
            <Rows>
              <Text variant="headline">Look at these again</Text>
              {missed.map(({ q, i }) => (
                <Row key={q.id} title={q.question} onPress={() => setOpen(i)} />
              ))}
            </Rows>
          )}
        </Layer>
        <BottomSheet visible={open !== null} onDismiss={() => setOpen(null)} title={open !== null ? questions[open].question : ''} primary={{ label: 'OK', onPress: () => setOpen(null) }}>
          {open !== null && (
            <>
              <Text color="text-muted">{`You said: ${questions[open].options[answers[open]]}`}</Text>
              <Text>{`Answer: ${questions[open].options[questions[open].correctIndex]}`}</Text>
              <Text color="text-muted">{questions[open].explanation}</Text>
            </>
          )}
        </BottomSheet>
      </>
    );
  }

  const at = reviewing ? answers.length - 1 : answers.length;
  const question = questions[at];
  const pick = (i: number) => {
    setAnswers([...answers, i]);
    setReviewing(true);
    onAnswer?.(question, i === question.correctIndex, i);
  };
  const next = () => {
    setReviewing(false);
    if (answers.length === total) onFinish(answers.filter((a, i) => a === questions[i].correctIndex).length, total);
  };

  return (
    <Layer
      leave="close"
      onLeave={onLeave}
      step={{ at: at + 1, of: total }}
      footer={reviewing ? <Button label={answers.length === total ? 'See how you did' : 'Next'} onPress={next} block /> : null}
    >
      {reviewing ? <AnswerBody key={question.id} question={question} chosen={answers[at]} refId={refId} /> : <QuestionBody key={question.id} question={question} onPick={pick} />}
    </Layer>
  );
}

const useStyles = makeStyles((t) => ({
  options: { gap: t.space[3], marginTop: t.space[2] },
  option: { minHeight: 56, justifyContent: 'center', paddingHorizontal: t.space[4], paddingVertical: t.space[4], borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors['border-strong'] },
  pressed: { backgroundColor: t.colors.tint },
}));
