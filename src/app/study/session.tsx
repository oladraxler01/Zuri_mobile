import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { MarkdownText } from '@/components/markdown-text';
import { ReportAnswer } from '@/components/report-answer';
import { CardButtons, CardFace } from '@/components/study/card-runner';
import { AnswerBody, QuestionBody } from '@/components/study/quiz-runner';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { useProgress } from '@/context/progress-context';
import { askZuri } from '@/services/ai-api';
import { currentUser } from '@/services/api-client';
import { sendStudySession } from '@/services/progress-api';
import { BottomSheet, Button, Text, useTheme } from '@/theme';
import { courseMastery, LEVEL_LABEL, type MasteryLevel } from '@/utils/mastery';
import { buildSession, type SessionItem, type SessionMode } from '@/utils/study-session';
import { formatClock } from '@/utils/time';
import { searchTranscript } from '@/utils/transcript-search';

type Answer = { item: SessionItem; correct: boolean };
type Question = Extract<SessionItem, { kind: 'question' }>;

/** A practice session: questions and cards from the weakest topics, one to a screen, then how it went. */
export default function StudySessionScreen() {
  const params = useLocalSearchParams<{ courseId?: string; concept?: string; mode?: string }>();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const progress = useProgress();
  const { state } = useAcademic();

  const [items] = useState<SessionItem[]>(() =>
    buildSession(
      { courseId: params.courseId || undefined, concept: params.concept || undefined, mode: (params.mode as SessionMode) || 'mixed', size: state.preferences.sessionSize || 8 },
      { lectures, materials, events: progress.events },
    ),
  );
  /** Levels before the session, to say what moved. */
  const [before] = useState(() => {
    const levels = new Map<string, MasteryLevel>();
    new Set(items.map((i) => i.source.courseId)).forEach((id) => id && courseMastery(id, lectures, materials, progress.events).forEach((c) => levels.set(c.concept.toLowerCase(), c.level)));
    return levels;
  });
  const [at, setAt] = useState(0);
  /** The option picked, or for a card whether the answer is showing. */
  const [picked, setPicked] = useState<number | null>(null);
  const [shown, setShown] = useState(false);
  const [explain, setExplain] = useState(false);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [startedAt] = useState(() => Date.now());

  const leave = () => leaveLayer('/study');

  if (!items.length) {
    return (
      <Layer
        focus
        leave="close"
        onLeave={leave}
        footer={<Button label="Record a class" onPress={() => router.replace({ pathname: '/lecture-recording', params: { quick: '1' } } as unknown as Href)} block />}
      >
        <Mark icon="flash-outline" />
        <Statement>Nothing to practise yet</Statement>
        <Text variant="title-2" color="text-muted">
          Zuri makes practice from your own lectures and notes. Record a class or upload notes first.
        </Text>
      </Layer>
    );
  }

  if (at >= items.length) return <Finished answers={answers} before={before} onLeave={leave} />;

  const item = items[at];
  const record = (correct: boolean) => {
    progress.log({
      type: item.kind === 'question' ? 'quiz-answer' : 'flashcard',
      courseId: item.source.courseId,
      courseCode: item.source.courseCode,
      concept: item.concept,
      correct,
      sourceId: item.source.id,
      sourceKind: item.source.kind,
    });
    const all = [...answers, { item, correct }];
    setAnswers(all);
    return all;
  };

  const next = (all: Answer[]) => {
    setPicked(null);
    setShown(false);
    if (at === items.length - 1) {
      const minutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));
      progress.log({
        type: 'study-session',
        courseId: params.courseId || undefined,
        courseCode: params.courseId ? item.source.courseCode : undefined,
        minutes,
        label: params.concept ? `Review: ${params.concept}` : params.mode === 'weak' ? 'Weak-topic review' : `${items.length}-item session`,
      });
      // Also count it in the account's study time and streak (POST /analytics/study-sessions).
      if (currentUser()) {
        sendStudySession({
          minutes,
          quizzesCompleted: all.some((a) => a.item.kind === 'question') ? 1 : 0,
          flashcardsReviewed: all.filter((a) => a.item.kind === 'card').length,
          materialsReviewed: new Set(all.filter((a) => a.item.source.kind === 'material').map((a) => a.item.source.id)).size,
        }).catch((e) => console.warn('[study] session not sent to the server', e));
      }
    }
    setAt(at + 1);
  };

  const step = { at: at + 1, of: items.length };
  if (item.kind === 'card') {
    return (
      <Layer
        tone="forest"
        focus
        leave="close"
        onLeave={leave}
        label={item.source.courseCode}
        step={step}
        footer={<CardButtons shown={shown} onShow={() => setShown(true)} onRate={(knew) => next(record(knew))} />}
      >
        <CardFace key={item.key} card={item.card} shown={shown} refId={item.source.id} />
      </Layer>
    );
  }
  return (
    <>
      <Layer
        leave="close"
        onLeave={leave}
        label={item.source.courseCode}
        step={step}
        footer={
          picked !== null ? (
            <>
              <Button label={at === items.length - 1 ? 'See how you did' : 'Next'} onPress={() => next(answers)} block />
              <TextLink center label="Explain it" onPress={() => setExplain(true)} />
            </>
          ) : null
        }
      >
        {picked === null ? (
          <QuestionBody
            key={item.key}
            question={item.q}
            onPick={(i) => {
              setPicked(i);
              record(i === item.q.correctIndex);
            }}
          />
        ) : (
          <AnswerBody key={item.key} question={item.q} chosen={picked} refId={item.source.id} />
        )}
      </Layer>
      {explain && picked !== null && <ExplainSheet key={item.key} item={item} chosen={picked} onClose={() => setExplain(false)} />}
    </>
  );
}

/** Why the answer is right, from Zuri, with where it was taught. */
function ExplainSheet({ item, chosen, onClose }: { item: Question; chosen: number; onClose: () => void }) {
  const { colors } = useTheme();
  const { lectures } = useLectures();
  const lecture = item.source.kind === 'lecture' ? lectures.find((l) => l.id === item.source.id) : undefined;
  const moments = lecture?.analysis ? searchTranscript(lecture.analysis.transcript, item.concept ?? item.q.question, 2) : [];
  const concept = lecture?.analysis?.concepts.find((c) => c.title === item.concept);
  const [ai, setAi] = useState({ busy: true, text: '', error: '' });
  const live = useRef(true);

  const run = async () => {
    setAi({ busy: true, text: '', error: '' });
    const right = item.q.options[item.q.correctIndex];
    const wrong = chosen !== item.q.correctIndex ? item.q.options[chosen] : undefined;
    const context = [
      concept ? `${concept.title}: ${concept.summary}` : '',
      item.q.explanation ? `Explanation given with the question: ${item.q.explanation}` : '',
      ...moments.map((m) => `Lecture at ${formatClock(m.start)}: ${m.text}`),
    ].filter(Boolean);
    const query =
      `I'm revising this question.\nQuestion: ${item.q.question}\n${wrong ? `My answer: ${wrong}\n` : ''}Correct answer: ${right}\n` +
      `In 2-3 short sentences, say why the correct answer is right${wrong ? ' and why mine is wrong' : ''}. Add a short real-world example only if it helps. No intro, no closing offer.`;
    try {
      const text = await askZuri(query, context, []);
      if (live.current) setAi({ busy: false, text, error: '' });
    } catch (e) {
      if (live.current) setAi({ busy: false, text: '', error: e instanceof Error ? e.message : 'Zuri couldn’t explain this right now.' });
    }
  };
  useEffect(() => {
    live.current = true;
    run();
    return () => {
      live.current = false;
    };
  }, []);

  const go = (href: unknown) => {
    onClose();
    router.push(href as Href);
  };
  return (
    <BottomSheet visible onDismiss={onClose} title={item.concept ?? 'Why?'} primary={{ label: 'Got it', onPress: onClose }}>
      {ai.busy ? (
        <ActivityIndicator color={colors.text} accessibilityLabel="Zuri is explaining" />
      ) : ai.text ? (
        <>
          <MarkdownText text={ai.text} />
          <ReportAnswer text={ai.text} surface="chat" refId={item.source.id} />
        </>
      ) : (
        <>
          <Text>{concept?.summary || item.q.explanation || ai.error}</Text>
          <TextLink label="Ask Zuri again" onPress={run} />
        </>
      )}
      <Rows>
        {moments.map((m) => (
          <Row
            key={m.start}
            icon="play-circle-outline"
            title={`“${m.text}”`}
            hint={`In class, ${formatClock(m.start)}`}
            onPress={() => go({ pathname: '/lecture/[id]/transcript', params: { id: lecture!.id, t: String(m.start) } })}
          />
        ))}
        <Row icon="sparkles-outline" title="Ask more about this" onPress={() => go({ pathname: '/ask', params: { courseId: item.source.courseId ?? '', q: item.concept ?? item.q.question } })} />
      </Rows>
    </BottomSheet>
  );
}

function Finished({ answers, before, onLeave }: { answers: Answer[]; before: Map<string, MasteryLevel>; onLeave: () => void }) {
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { events } = useProgress();
  const [open, setOpen] = useState(false);
  const right = answers.filter((a) => a.correct).length;

  const after = new Map<string, MasteryLevel>();
  new Set(answers.map((a) => a.item.source.courseId)).forEach((id) => id && courseMastery(id, lectures, materials, events).forEach((c) => after.set(c.concept.toLowerCase(), c.level)));
  const topics = [...new Set(answers.map((a) => a.item.concept).filter((c): c is string => !!c))];
  const missed = answers.find((a) => !a.correct && a.item.concept)?.item.concept;

  return (
    <>
      <Layer
        tone="forest"
        focus
        footer={
          <>
            <Button label="Done" onPress={onLeave} block />
            <TextLink center label="Practise again" onPress={() => router.replace({ pathname: '/study/session', params: { mode: 'weak', again: String(Date.now()) } } as unknown as Href)} />
          </>
        }
      >
        <Mark icon="checkmark" />
        <Statement>{`${right} of ${answers.length}`}</Statement>
        <Text variant="title-2" color="text-muted">
          {missed ? `${missed} needs one more go.` : 'You got them all.'}
        </Text>
        {topics.length > 0 && <TextLink label="What changed?" onPress={() => setOpen(true)} />}
      </Layer>
      <BottomSheet visible={open} onDismiss={() => setOpen(false)} title="What you practised" primary={{ label: 'OK', onPress: () => setOpen(false) }}>
        <Rows>
          {topics.map((c) => {
            const was = before.get(c.toLowerCase()) ?? 'new';
            const is = after.get(c.toLowerCase()) ?? 'new';
            return <Row key={c} title={c} hint={was === is ? LEVEL_LABEL[is] : `${LEVEL_LABEL[was]} → ${LEVEL_LABEL[is]}`} />;
          })}
        </Rows>
      </BottomSheet>
    </>
  );
}
