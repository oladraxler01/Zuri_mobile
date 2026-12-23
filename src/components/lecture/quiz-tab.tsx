import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { LectureQuestion } from '@/types/lecture';
import { ReportAnswer } from '@/components/report-answer';
import { useSchoolWords } from '@/context/school-words-context';
import { useTabStyles } from './tab-styles';
import { makeStyles, useTheme } from '@/theme';

interface Props {
  questions: LectureQuestion[];
  /** The lecture or material these came from, sent with a report. */
  refId?: string;
  best?: { score: number; total: number };
  onFinish: (score: number, total: number) => void;
  /** called once per question when its answer is checked */
  onAnswer?: (question: LectureQuestion, correct: boolean, chosenIndex: number) => void;
}

/** The whole question as a reviewer needs to see it. */
export function questionText(q: LectureQuestion): string {
  return [
    q.question,
    ...q.options.map((o, i) => `${String.fromCharCode(65 + i)}. ${o}`),
    `Answer: ${q.options[q.correctIndex] ?? ''}`,
    q.explanation,
  ].join('\n');
}

/** One question at a time → instant feedback → results with review. */
export function QuizTab({ questions, refId, best, onFinish, onAnswer }: Props) {
  const words = useSchoolWords();
  const t = useTabStyles();
  const styles = useStyles();
  const { colors } = useTheme();
  const [started, setStarted] = useState(false);
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [answers, setAnswers] = useState<number[]>([]);
  const [done, setDone] = useState(false);

  if (!questions.length) {
    return (
      <View style={t.empty}>
        <Ionicons name="help-circle-outline" size={28} color={colors['text-subtle']} />
        <Text style={t.emptyText}>No questions for this {words.lecture} yet.</Text>
      </View>
    );
  }

  const restart = () => {
    setStarted(true);
    setIdx(0);
    setSelected(null);
    setChecked(false);
    setAnswers([]);
    setDone(false);
  };

  // ── Intro ──
  if (!started) {
    return (
      <ScrollView contentContainerStyle={t.scroll}>
        <View style={[t.card, { alignItems: 'center', paddingVertical: 28 }]}>
          <View style={styles.introIcon}>
            <Ionicons name="help" size={26} color={colors.text} />
          </View>
          <Text style={styles.introTitle}>Check what you remember</Text>
          <Text style={[t.body, { textAlign: 'center', marginBottom: 18 }]}>
            {questions.length} questions from this {words.lecture}. About {Math.max(1, Math.round(questions.length * 0.75))}{' '}
            minutes.
          </Text>
          {best && (
            <Text style={styles.best}>
              Your best: {best.score}/{best.total}
            </Text>
          )}
          <Pressable style={({ pressed }) => [t.primaryBtn, { alignSelf: 'stretch' }, pressed && t.pressed]} onPress={restart}>
            <Text style={t.primaryBtnText}>{best ? 'Retake quiz' : 'Start quiz'}</Text>
            <Ionicons name="arrow-forward" size={18} color={colors['on-primary']} />
          </Pressable>
        </View>
      </ScrollView>
    );
  }

  // ── Results ──
  if (done) {
    const score = answers.filter((a, i) => a === questions[i].correctIndex).length;
    const pct = Math.round((score / questions.length) * 100);
    const message =
      pct === 100 ? 'Perfect score.' : pct >= 70 ? 'Solid. Review the ones you missed.' : 'Worth another look at the notes.';
    return (
      <ScrollView contentContainerStyle={t.scroll}>
        <View style={[t.card, { alignItems: 'center', paddingVertical: 24 }]}>
          <Text style={styles.scoreBig}>
            {score}
            <Text style={styles.scoreOf}>/{questions.length}</Text>
          </Text>
          <Text style={[t.body, { marginTop: 4 }]}>{message}</Text>
        </View>

        <Text style={[t.sectionHeading, { marginTop: 24 }]}>Review</Text>
        <View style={{ gap: 10 }}>
          {questions.map((q, i) => {
            const right = answers[i] === q.correctIndex;
            return (
              <View key={q.id} style={t.card}>
                <View style={styles.reviewTop}>
                  <Ionicons
                    name={right ? 'checkmark-circle' : 'close-circle'}
                    size={20}
                    color={right ? colors.success : colors.danger}
                  />
                  <Text style={styles.reviewQ}>{q.question}</Text>
                </View>
                {!right && (
                  <Text style={styles.reviewLine}>
                    You said: <Text style={{ color: colors.danger }}>{q.options[answers[i]]}</Text>
                  </Text>
                )}
                <Text style={styles.reviewLine}>
                  Answer: <Text style={{ color: colors.success }}>{q.options[q.correctIndex]}</Text>
                </Text>
                <Text style={styles.reviewExplain}>{q.explanation}</Text>
                <ReportAnswer text={questionText(q)} surface="quiz" refId={refId} />
              </View>
            );
          })}
        </View>

        <Pressable style={({ pressed }) => [t.primaryBtn, { marginTop: 20 }, pressed && t.pressed]} onPress={restart}>
          <Ionicons name="refresh" size={18} color={colors['on-primary']} />
          <Text style={t.primaryBtnText}>Retake quiz</Text>
        </Pressable>
      </ScrollView>
    );
  }

  // ── Question ──
  const q = questions[idx];
  const isLast = idx === questions.length - 1;
  const correct = selected === q.correctIndex;

  const onPrimary = () => {
    if (selected === null) return;
    if (!checked) {
      setChecked(true);
      onAnswer?.(q, selected === q.correctIndex, selected);
      return;
    }
    const nextAnswers = [...answers, selected];
    setAnswers(nextAnswers);
    if (isLast) {
      const score = nextAnswers.filter((a, i) => a === questions[i].correctIndex).length;
      onFinish(score, questions.length);
      setDone(true);
    } else {
      setIdx(idx + 1);
      setSelected(null);
      setChecked(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={t.scroll}>
      <View style={styles.progressRow}>
        <Text style={styles.progressText}>
          Question {idx + 1} of {questions.length}
        </Text>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${((idx + (checked ? 1 : 0)) / questions.length) * 100}%` }]} />
        </View>
      </View>

      <Text style={styles.question}>{q.question}</Text>

      <View style={{ gap: 10 }}>
        {q.options.map((opt, i) => {
          const isSel = selected === i;
          const showRight = checked && i === q.correctIndex;
          const showWrong = checked && isSel && !correct;
          return (
            <Pressable
              key={opt}
              disabled={checked}
              onPress={() => setSelected(i)}
              style={[
                styles.option,
                isSel && styles.optionSel,
                showRight && styles.optionRight,
                showWrong && styles.optionWrong,
              ]}
              accessibilityRole="radio"
              accessibilityState={{ checked: isSel }}
            >
              <View style={[styles.letter, isSel && !checked && styles.letterSel]}>
                <Text style={[styles.letterText, isSel && !checked && { color: colors['on-primary'] }]}>
                  {String.fromCharCode(65 + i)}
                </Text>
              </View>
              <Text style={styles.optionText}>{opt}</Text>
              {showRight && <Ionicons name="checkmark-circle" size={20} color={colors.success} />}
              {showWrong && <Ionicons name="close-circle" size={20} color={colors.danger} />}
            </Pressable>
          );
        })}
      </View>

      {checked && (
        <View style={[styles.feedback, { backgroundColor: correct ? colors['success-container'] : colors['danger-container'] }]}>
          <Text style={[styles.feedbackTitle, { color: correct ? colors.success : colors.danger }]}>
            {correct ? 'Correct' : 'Not quite'}
          </Text>
          <Text style={styles.feedbackText}>{q.explanation}</Text>
        </View>
      )}
      <ReportAnswer key={q.id} text={questionText(q)} surface="quiz" refId={refId} />

      <Pressable
        style={({ pressed }) => [t.primaryBtn, { marginTop: 20 }, selected === null && { opacity: 0.4 }, pressed && t.pressed]}
        disabled={selected === null}
        onPress={onPrimary}
      >
        <Text style={t.primaryBtnText}>{!checked ? 'Check answer' : isLast ? 'See results' : 'Next question'}</Text>
      </Pressable>
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  introIcon: {
    width: 56,
    height: 56,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space[4],
  },
  introTitle: { ...t.type['title-2'],
    color: t.colors.text,
    marginBottom: t.space[2],
  },
  best: { ...t.type.caption,
    color: t.colors['accent-text'],
    marginBottom: t.space[4],
  },
  progressRow: {
    gap: t.space[2],
    marginBottom: t.space[5],
  },
  progressText: { ...t.type.caption,
    color: t.colors['text-subtle'],
  },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: t.colors['surface-sunken'],
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: t.colors.accent,
  },
  question: { ...t.type['title-2'],
    color: t.colors.text,
    marginBottom: t.space[5],
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg, borderWidth: 1.5, borderColor: t.colors.border,
    padding: t.space[4], boxShadow: t.shadows.card
  },
  optionSel: {
    borderColor: t.colors.primary,
  },
  optionRight: {
    borderColor: t.colors.success,
    backgroundColor: t.colors['success-container'],
  },
  optionWrong: {
    borderColor: t.colors.danger,
    backgroundColor: t.colors['danger-container'],
  },
  letter: {
    width: 28,
    height: 28,
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterSel: {
    backgroundColor: t.colors.primary,
    borderColor: t.colors.primary,
  },
  letterText: { ...t.type.caption,
    color: t.colors.text,
  },
  optionText: { ...t.type.subhead,
    flex: 1,
    color: t.colors.text,
  },
  feedback: {
    borderRadius: t.radius.md,
    padding: t.space[4],
    marginTop: t.space[4],
  },
  feedbackTitle: { ...t.type.subhead,
    marginBottom: t.space[1],
  },
  feedbackText: { ...t.type.footnote,
    color: t.colors['text-muted'],
  },
  scoreBig: { ...t.type.display,
    color: t.colors.text,
  },
  scoreOf: { ...t.type.stat,
    color: t.colors['text-subtle'],
  },
  reviewTop: {
    flexDirection: 'row',
    gap: t.space[3],
    alignItems: 'flex-start',
    marginBottom: t.space[2],
  },
  reviewQ: { ...t.type.subhead,
    flex: 1,
    color: t.colors.text,
  },
  reviewLine: { ...t.type.footnote,
    color: t.colors['text-muted'],
    marginLeft: t.space[8],
    marginTop: 2,
  },
  reviewExplain: { ...t.type.footnote,
    color: t.colors['text-subtle'],
    marginLeft: t.space[8],
    marginTop: t.space[2],
  },
}));
