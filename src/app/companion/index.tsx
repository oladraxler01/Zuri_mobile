import React, { useEffect, useState } from 'react';
import { Share } from 'react-native';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, OneNumber, Statement, TextLink } from '@/components/layers';
import { AnswerBody, QuestionBody } from '@/components/study/quiz-runner';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useProgress } from '@/context/progress-context';
import { useSession } from '@/context/session-context';
import { getDailyQuestion, markAnswered, sendDailyAnswer, useCompanion } from '@/services/companion';
import { useFlag } from '@/services/feature-flags';
import { BottomSheet, Button, Text } from '@/theme';
import type { Lecture, LectureQuestion } from '@/types/lecture';
import { streakOf } from '@/utils/companion';
import { CHALLENGES, FACTS, lineFor } from '@/utils/companion-lines';
import { conceptForQuestion } from '@/utils/mastery';
import { localDateKey } from '@/utils/planner';

const SITE = 'https://zurilearn.com';

interface Ask {
  q: LectureQuestion;
  courseCode: string;
  courseId?: string;
  concept?: string;
  sourceId?: string;
  /** Zuri's id for it, when it came from the server. */
  serverId?: string;
  /** Already answered on another device. */
  answered?: number | null;
}

/** A question from the student's own lectures, a different one each day. */
function questionFromNotes(lectures: Lecture[], day: string): Ask | null {
  const all = lectures.flatMap((l) =>
    l.status === 'ready' && l.analysis && l.analysis.source !== 'sample'
      ? l.analysis.questions.map((q) => ({ q, courseCode: l.courseCode, courseId: l.courseId, sourceId: l.id, concept: conceptForQuestion(q, l.analysis!.concepts) }))
      : [],
  );
  if (!all.length) return null;
  const [y, m, d] = day.split('-').map(Number);
  return all[(Math.floor(Date.UTC(y, m - 1, d) / 86_400_000) * 7) % all.length];
}

const share = (message: string) => Share.share({ message }).catch(() => {});

/** Today with Zuri: one question, its answer, and the day is counted. Most notifications open here. */
export default function TodayWithZuriScreen() {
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
  const [step, setStep] = useState<'question' | 'answering' | 'answer' | 'done'>('question');
  const [extra, setExtra] = useState(false);

  useEffect(() => {
    if (!online) return;
    let live = true;
    getDailyQuestion()
      .then(
        (q) =>
          live &&
          setFromServer(q && { q: { id: 'daily', question: q.question, options: q.options, correctIndex: q.answer_index, explanation: q.explanation }, courseCode: q.course_code, concept: q.topic, serverId: q.id, answered: q.answered_choice }),
      )
      .catch(() => live && setFromServer(null));
    return () => {
      live = false;
    };
  }, [online]);

  const today = localDateKey(now);
  const loading = online && fromServer === undefined;
  // From the student's own notes, when the server has nothing or can't be reached.
  const ask = (online ? fromServer : null) ?? questionFromNotes(lectures, today);
  const saved = companion?.answered;
  const choice = saved && ask && saved.day === today && saved.question === ask.q.question ? saved.choice : ask?.answered ?? null;
  const leave = () => leaveLayer('/(tabs)');

  const pick = (i: number) => {
    if (!ask || choice !== null || !companion) return;
    markAnswered(ask.q.question, i);
    if (ask.serverId) void sendDailyAnswer(ask.serverId, i);
    log({
      type: 'quiz-answer',
      correct: i === ask.q.correctIndex,
      courseCode: ask.courseCode,
      concept: ask.concept,
      courseId: ask.courseId ?? state.courses.find((c) => c.code === ask.courseCode)?.id,
      ...(ask.sourceId ? { sourceId: ask.sourceId, sourceKind: 'lecture' as const } : {}),
      label: 'Question of the day',
    });
    setStep('answer');
  };

  if (loading) {
    return (
      <Layer tone="forest" focus leave="close" onLeave={leave} label="Question of the day">
        <Text color="text-muted" accessibilityLabel="Loading today’s question">
          Finding today’s question…
        </Text>
      </Layer>
    );
  }
  if (!ask) {
    return (
      <Layer tone="forest" focus leave="close" onLeave={leave} footer={<Button label="Add notes" onPress={() => router.push('/material/new' as Href)} block />}>
        <Mark icon="sparkles-outline" />
        <Statement>One question a day</Statement>
        <Text color="text-muted">Record a class or upload notes, and Zuri will ask you about them.</Text>
      </Layer>
    );
  }
  if (step === 'answering') {
    return (
      <Layer leave="close" onLeave={leave} label={ask.courseCode}>
        <QuestionBody question={ask.q} onPick={pick} />
      </Layer>
    );
  }
  if (step === 'answer' && choice !== null) {
    return (
      <Layer leave="close" onLeave={leave} label={ask.courseCode} footer={<Button label="Next" onPress={() => setStep('done')} block />}>
        <AnswerBody question={ask.q} chosen={choice} refId={ask.sourceId} />
      </Layer>
    );
  }
  if (step === 'done' || choice !== null) {
    const days = `${streak.days} ${streak.days === 1 ? 'day' : 'days'} in a row`;
    return (
      <>
        <Layer
          tone="forest"
          focus
          leave="close"
          onLeave={leave}
          footer={
            <>
              <Button label="Done" onPress={leave} block />
              <TextLink center label="Practise some more" onPress={() => router.push('/study' as Href)} />
            </>
          }
        >
          <OneNumber value={`${streak.days}`} label={streak.days === 1 ? 'day in a row' : 'days in a row'} />
          <Text color="text-muted">Today is counted. See you tomorrow.</Text>
          <TextLink label="Something for later" onPress={() => setExtra(true)} />
        </Layer>
        <BottomSheet visible={extra} onDismiss={() => setExtra(false)} title="Did you know?" primary={{ label: 'OK', onPress: () => setExtra(false) }}>
          <Text>{lineFor(FACTS, now)}</Text>
          <Text color="text-muted">{`Today’s challenge: ${lineFor(CHALLENGES, now)}`}</Text>
          <TextLink label="Share this fact" onPress={() => share(`Did you know? ${lineFor(FACTS, now)}`)} />
          {streak.days >= 2 && <TextLink label="Share my streak" onPress={() => share(`${days} of studying with Zuri. What’s your streak? ${SITE}`)} />}
        </BottomSheet>
      </>
    );
  }
  return (
    <Layer
      tone="forest"
      focus
      leave="close"
      onLeave={leave}
      label="Question of the day"
      footer={
        <>
          <Button label="Answer it" onPress={() => setStep('answering')} block />
          <TextLink center tone="text-muted" label="Not today" onPress={leave} />
        </>
      }
    >
      <Statement>{ask.q.question}</Statement>
      <Text color="text-muted">{[ask.courseCode, streak.days > 0 && `${streak.days} ${streak.days === 1 ? 'day' : 'days'} in a row so far`].filter(Boolean).join(' · ')}</Text>
    </Layer>
  );
}
