import React, { useEffect, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, makeStyles, Skeleton, Text, useTheme } from '@/theme';
import { CompanionScreen } from '@/components/companion-screen';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useProgress } from '@/context/progress-context';
import { useSession } from '@/context/session-context';
import { getDailyQuestion, markAnswered, useCompanion } from '@/services/companion';
import { useFlag } from '@/services/feature-flags';
import { streakOf } from '@/utils/companion';
import { CHALLENGES, FACTS, lineFor, THOUGHTS } from '@/utils/companion-lines';
import type { Lecture } from '@/types/lecture';
import { conceptForQuestion } from '@/utils/mastery';
import { localDateKey } from '@/utils/planner';

const SITE = 'https://zurilearn.com';

interface Ask {
  question: string;
  options: string[];
  answer: number;
  explanation: string;
  courseCode: string;
  courseId?: string;
  concept?: string;
  sourceId?: string;
}

/** A question from the student's own lectures, a different one each day. */
function questionFromNotes(lectures: Lecture[], day: string): Ask | null {
  const all = lectures.flatMap((l) =>
    l.status === 'ready' && l.analysis && l.analysis.source !== 'sample'
      ? l.analysis.questions.map((q) => ({
          question: q.question, options: q.options, answer: q.correctIndex, explanation: q.explanation, courseCode: l.courseCode,
          courseId: l.courseId, sourceId: l.id, concept: conceptForQuestion(q, l.analysis!.concepts),
        }))
      : [],
  );
  if (!all.length) return null;
  const [y, m, d] = day.split('-').map(Number);
  return all[(Math.floor(Date.UTC(y, m - 1, d) / 86_400_000) * 7) % all.length];
}

const share = (message: string) => Share.share({ message }).catch(() => {});

/** Today with Zuri: the streak, one question, a fact, a thought and a challenge. Most notifications open here. */
export default function TodayWithZuriScreen() {
  const styles = useStyles();
  const now = new Date();
  const { events, log } = useProgress();
  const { lectures } = useLectures();
  const { state } = useAcademic();
  const { user } = useSession();
  const companion = useCompanion();
  const online = useFlag('companion') && !!user;
  const streak = streakOf(events, now);
  // undefined: still asking the server; null: nothing from it.
  const [fromServer, setFromServer] = useState<Ask | null | undefined>(undefined);

  useEffect(() => {
    if (!online) return;
    let live = true;
    getDailyQuestion()
      .then((q) => live && setFromServer(q && { question: q.question, options: q.options, answer: q.answer_index, explanation: q.explanation, courseCode: q.course_code, concept: q.topic }))
      .catch(() => live && setFromServer(null));
    return () => {
      live = false;
    };
  }, [online]);

  // From the student's own notes, when the server has nothing or can't be reached.
  const today = localDateKey(now);
  const mine = questionFromNotes(lectures, today);
  const loading = online && fromServer === undefined;
  const ask = (online ? fromServer : null) ?? mine;

  const saved = companion?.answered;
  const choice = saved && ask && saved.day === today && saved.question === ask.question ? saved.choice : null;
  const pick = (i: number) => {
    if (!ask || choice !== null || !companion) return;
    markAnswered(ask.question, i);
    log({
      type: 'quiz-answer', correct: i === ask.answer, courseCode: ask.courseCode, concept: ask.concept,
      courseId: ask.courseId ?? state.courses.find((c) => c.code === ask.courseCode)?.id,
      ...(ask.sourceId ? { sourceId: ask.sourceId, sourceKind: 'lecture' as const } : {}),
      label: 'Question of the day',
    });
  };
  const fact = lineFor(FACTS, now);
  const challenge = lineFor(CHALLENGES, now);

  return (
    <CompanionScreen eyebrow={now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase()} title="Today with Zuri" subtitle={lineFor(THOUGHTS, now)}>
      <View style={styles.hero}>
        <Text style={styles.heroNumber}>{streak.days}</Text>
        <Text style={styles.heroLabel}>{streak.days === 1 ? 'day in a row' : 'days in a row'}</Text>
        <Text style={styles.heroBody}>
          {streak.activeToday ? 'Today is counted. See you tomorrow.' : streak.days ? 'Answer the question below to keep it going.' : 'Answer the question below to start one.'}
        </Text>
        {streak.days >= 2 ? (
          <Button size="sm" variant="tonal" icon="share-outline" label="Share my streak" onPress={() => share(`${streak.days} days in a row of studying with Zuri. What’s your streak? ${SITE}`)} />
        ) : null}
      </View>

      {loading ? (
        <Card eyebrow="QUESTION OF THE DAY">
          <View style={styles.stack} accessibilityLabel="Loading today’s question">
            <Skeleton height={20} />
            <Skeleton height={48} />
            <Skeleton height={48} />
          </View>
        </Card>
      ) : ask ? (
        <Card eyebrow={`QUESTION OF THE DAY · ${ask.courseCode}`} title={ask.question}>
          <View style={styles.stack}>
            {ask.options.map((o, i) => (
              <Option key={i} text={o} onPress={() => pick(i)} state={choice === null ? 'open' : i === ask.answer ? 'right' : i === choice ? 'wrong' : 'other'} />
            ))}
            {choice !== null ? (
              <>
                <Text style={styles.body}>
                  {choice === ask.answer ? 'That’s right. ' : `The answer is “${ask.options[ask.answer]}”. `}
                  {ask.explanation}
                </Text>
                <Button label="Keep practising" onPress={() => router.push('/study' as Href)} />
              </>
            ) : null}
          </View>
        </Card>
      ) : (
        <Card
          eyebrow="QUESTION OF THE DAY"
          body="Record a class or upload notes, and Zuri will ask you one question a day about them."
          action={<Button size="sm" label="Add notes" onPress={() => router.push('/material/new' as Href)} />}
        />
      )}

      <Card eyebrow="DID YOU KNOW" body={fact} action={<Button size="sm" variant="text" icon="share-outline" label="Share this fact" onPress={() => share(`Did you know? ${fact}`)} />} />
      <Card eyebrow="TODAY’S CHALLENGE" body={challenge} action={<Button size="sm" variant="text" icon="share-outline" label="Challenge a friend" onPress={() => share(`Today’s study challenge: ${challenge} ${SITE}`)} />} />
      <Button block variant="secondary" icon="stats-chart-outline" label="See your week" onPress={() => router.push('/companion/week' as Href)} />
    </CompanionScreen>
  );
}

function Option({ text, state, onPress }: { text: string; state: 'open' | 'right' | 'wrong' | 'other'; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const done = state !== 'open';
  return (
    <Pressable
      onPress={onPress}
      disabled={done}
      accessibilityRole="button"
      accessibilityState={{ disabled: done }}
      accessibilityLabel={`${text}${state === 'right' ? ', correct answer' : state === 'wrong' ? ', your answer, not correct' : ''}`}
      style={[styles.option, state === 'right' && styles.right, state === 'wrong' && styles.wrong]}
    >
      <Text style={[styles.body, { flex: 1 }]}>{text}</Text>
      {state === 'right' ? <Ionicons name="checkmark-circle-outline" size={20} color={colors.success} /> : null}
      {state === 'wrong' ? <Ionicons name="close-circle-outline" size={20} color={colors.danger} /> : null}
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space[3], marginTop: t.space[2] },
  hero: { backgroundColor: t.colors['surface-inverse'], borderRadius: t.radius.lg, padding: t.space[5], gap: t.space[2], alignItems: 'flex-start' },
  heroNumber: { ...t.type.display, color: t.colors.accent },
  heroLabel: { ...t.type.headline, color: t.colors['text-on-inverse'] },
  heroBody: { ...t.type.callout, color: t.colors['text-on-inverse'] },
  body: { ...t.type.callout, color: t.colors.text },
  option: {
    minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingHorizontal: t.space[4], paddingVertical: t.space[3],
    borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors['border-strong'],
  },
  right: { borderColor: t.colors.success, backgroundColor: t.colors['success-container'] },
  wrong: { borderColor: t.colors.danger, backgroundColor: t.colors['danger-container'] },
}));
