import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, StatusBar, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { useProgress } from '@/context/progress-context';
import { useAcademic } from '@/context/academic-context';
import { buildSession, type SessionItem, type SessionMode } from '@/utils/study-session';
import { courseMastery, LEVEL_LABEL, type MasteryLevel } from '@/utils/mastery';
import { searchTranscript } from '@/utils/transcript-search';
import { formatClock } from '@/utils/time';
import { StateView } from '@/components/states/state-view';
import { questionText } from '@/components/lecture/quiz-tab';
import { ReportAnswer } from '@/components/report-answer';
import { MarkdownText } from '@/components/markdown-text';
import { askZuri } from '@/services/ai-api';
import { sendStudySession } from '@/services/progress-api';
import { currentUser } from '@/services/api-client';
import { lightColors, radius, space, makeStyles, useTheme } from '@/theme';

type Answer = { item: SessionItem; correct: boolean };

/** Personalised study session: questions + flashcards from your weakest topics, then a summary. */
export default function StudySessionScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ courseId?: string; concept?: string; mode?: string }>();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const progress = useProgress();
  const { state: academic } = useAcademic();

  const [items] = useState<SessionItem[]>(() =>
    buildSession(
      {
        courseId: params.courseId || undefined,
        concept: params.concept || undefined,
        mode: (params.mode as SessionMode) || 'mixed',
        size: academic.preferences.sessionSize || 8,
      },
      { lectures, materials, events: progress.events }
    )
  );
  // Mastery before the session, to show what moved.
  const before = useRef<Map<string, MasteryLevel>>(new Map());
  useEffect(() => {
    const ids = Array.from(new Set(items.map((i) => i.source.courseId).filter(Boolean))) as string[];
    ids.forEach((cid) =>
      courseMastery(cid, lectures, materials, progress.events).forEach((c) => before.current.set(c.concept.toLowerCase(), c.level))
    );
  }, []);

  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [explain, setExplain] = useState(false);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [done, setDone] = useState(false);
  const startedAt = useRef(Date.now());
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (done) return;
    const t = setInterval(() => setElapsed(Math.round((Date.now() - startedAt.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, [done]);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/study' as Href));

  if (!items.length) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center' }]}>
        <StateView
          icon="book-outline"
          title="Nothing to practise yet"
          message="Study sessions use questions and flashcards from your processed lectures and materials. Record a lecture or upload notes first."
          primary={{ label: 'Record a lecture', icon: 'mic', onPress: () => router.replace('/lecture-recording' as Href) }}
          secondary={{ label: 'Go back', onPress: goBack }}
        />
      </SafeAreaView>
    );
  }

  const item = items[idx];
  const last = idx === items.length - 1;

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
    setAnswers((a) => [...a, { item, correct }]);
  };

  const finish = () => {
    const minutes = Math.max(1, Math.round((Date.now() - startedAt.current) / 60000));
    progress.log({
      type: 'study-session',
      courseId: params.courseId || undefined,
      courseCode: params.courseId ? item.source.courseCode : undefined,
      minutes,
      label: params.concept ? `Review: ${params.concept}` : params.mode === 'weak' ? 'Weak-topic review' : `${items.length}-item session`,
    });
    // Also count it in the account's study stats and streak (POST /analytics/study-sessions).
    if (currentUser()) {
      const all = [...answers];
      sendStudySession({
        minutes,
        quizzesCompleted: all.some((a) => a.item.kind === 'question') ? 1 : 0,
        flashcardsReviewed: all.filter((a) => a.item.kind === 'card').length,
        materialsReviewed: new Set(all.filter((a) => a.item.source.kind === 'material').map((a) => a.item.source.id)).size,
      }).catch((e) => console.warn('[study] session not sent to the server', e));
    }
    setDone(true);
  };

  const next = () => {
    setSelected(null);
    setChecked(false);
    setFlipped(false);
    setExplain(false);
    if (last) finish();
    else setIdx(idx + 1);
  };

  if (done) return <Completion answers={answers} seconds={elapsed} before={before.current} params={params} />;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <Pressable onPress={goBack} hitSlop={10} accessibilityLabel="End session">
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.timer}>{formatClock(elapsed)}</Text>
        <Text style={styles.count}>
          {idx + 1}/{items.length}
        </Text>
      </View>
      <View style={styles.progress}>
        <View style={[styles.progressFill, { width: `${((idx + (checked || flipped ? 1 : 0)) / items.length) * 100}%` }]} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.eyebrow}>
          {item.source.courseCode ? `${item.source.courseCode} · ` : ''}
          {item.concept ?? (item.kind === 'question' ? 'QUESTION' : 'FLASHCARD')}
        </Text>

        {item.kind === 'question' ? (
          <>
            <Text style={styles.question}>{item.q.question}</Text>
            <View style={{ gap: 10 }}>
              {item.q.options.map((o, i) => {
                const isSel = selected === i;
                const right = checked && i === item.q.correctIndex;
                const wrong = checked && isSel && i !== item.q.correctIndex;
                return (
                  <Pressable
                    key={o}
                    disabled={checked}
                    onPress={() => setSelected(i)}
                    style={[styles.option, isSel && styles.optionSel, right && styles.optionRight, wrong && styles.optionWrong]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isSel }}
                  >
                    <Text style={styles.optionText}>{o}</Text>
                    {right && <Ionicons name="checkmark-circle" size={20} color={colors.success} />}
                    {wrong && <Ionicons name="close-circle" size={20} color={colors.danger} />}
                  </Pressable>
                );
              })}
            </View>
            {checked && (
              <View style={[styles.feedback, { backgroundColor: selected === item.q.correctIndex ? colors['success-container'] : colors['danger-container'] }]}>
                <Text style={[styles.feedbackTitle, { color: selected === item.q.correctIndex ? colors.success : colors.danger }]}>
                  {selected === item.q.correctIndex ? 'Correct' : 'Not quite'}
                </Text>
                <Text style={styles.feedbackText}>{item.q.explanation}</Text>
                {selected !== item.q.correctIndex && !explain && (
                  <Pressable onPress={() => setExplain(true)} style={styles.explainBtn}>
                    <Ionicons name="school-outline" size={16} color={colors.text} />
                    <Text style={styles.explainText}>Explain it</Text>
                  </Pressable>
                )}
                {explain && <Tutor item={item} lectures={lectures} chosen={selected ?? undefined} />}
              </View>
            )}
          </>
        ) : (
          <>
            <Pressable style={[styles.card, flipped && styles.cardFlipped]} onPress={() => setFlipped(true)} accessibilityRole="button" accessibilityHint="Tap to reveal the answer">
              <Text style={[styles.cardTag, flipped && { color: colors.accent }]}>{flipped ? 'ANSWER' : 'TAP TO REVEAL'}</Text>
              <Text style={[styles.cardText, flipped && { color: colors['on-primary'] }]}>{flipped ? item.card.answer : item.card.question}</Text>
            </Pressable>
            {flipped && <Text style={styles.rateHint}>How did you do?</Text>}
          </>
        )}
        <ReportAnswer
          key={item.key}
          text={item.kind === 'question' ? questionText(item.q) : `${item.card.question}\n${item.card.answer}`}
          surface={item.kind === 'question' ? 'quiz' : 'flashcards'}
          refId={item.source.id}
        />
      </ScrollView>

      <View style={styles.footer}>
        {item.kind === 'question' ? (
          <Pressable
            style={[styles.primary, selected === null && { opacity: 0.4 }]}
            disabled={selected === null}
            onPress={() => {
              if (!checked) {
                setChecked(true);
                record(selected === item.q.correctIndex);
              } else next();
            }}
          >
            <Text style={styles.primaryText}>{!checked ? 'Check' : last ? 'Finish' : 'Next'}</Text>
          </Pressable>
        ) : flipped ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Pressable
              style={[styles.secondary, { flex: 1 }]}
              onPress={() => {
                record(false);
                next();
              }}
            >
              <Text style={styles.secondaryText}>Still learning</Text>
            </Pressable>
            <Pressable
              style={[styles.primary, { flex: 1 }]}
              onPress={() => {
                record(true);
                next();
              }}
            >
              <Text style={styles.primaryText}>Got it</Text>
            </Pressable>
          </View>
        ) : (
          <Pressable style={styles.primary} onPress={() => setFlipped(true)}>
            <Text style={styles.primaryText}>Show answer</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

/** Step-by-step help after a wrong answer: the explanation + where it was taught in the lecture. */
function Tutor({
  item,
  lectures,
  chosen,
}: {
  item: Extract<SessionItem, { kind: 'question' }>;
  lectures: ReturnType<typeof useLectures>['lectures'];
  chosen?: number;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const lecture = item.source.kind === 'lecture' ? lectures.find((l) => l.id === item.source.id) : undefined;
  const moments = lecture?.analysis ? searchTranscript(lecture.analysis.transcript, item.concept ?? item.q.question, 2) : [];
  const concept = lecture?.analysis?.concepts.find((c) => c.title === item.concept);
  const [ai, setAi] = useState<{ busy: boolean; text: string; error: string }>({ busy: false, text: '', error: '' });

  // Zuri's AI explains the mistake, grounded in the concept and lecture moments above (chat.generate).
  const explainWithAI = async () => {
    setAi({ busy: true, text: '', error: '' });
    const right = item.q.options[item.q.correctIndex];
    const picked = chosen !== undefined ? item.q.options[chosen] : undefined;
    const context = [
      concept ? `${concept.title}: ${concept.summary}` : '',
      item.q.explanation ? `Explanation given with the question: ${item.q.explanation}` : '',
      ...moments.map((m) => `Lecture at ${formatClock(m.start)}: ${m.text}`),
    ].filter(Boolean);
    const query =
      `I'm revising and got this question wrong.\nQuestion: ${item.q.question}\n` +
      (picked ? `My answer: ${picked}\n` : '') +
      `Correct answer: ${right}\n` +
      'In 2-3 short sentences, say why the correct answer is right' +
      (picked ? ' and why mine is wrong' : '') +
      '. Add a short real-world example only if it helps. No intro, no closing offer.';
    try {
      setAi({ busy: false, text: await askZuri(query, context, []), error: '' });
    } catch (e) {
      setAi({ busy: false, text: '', error: e instanceof Error ? e.message : 'Zuri couldn’t explain this right now.' });
    }
  };

  return (
    <View style={styles.tutor}>
      <Text style={styles.tutorStep}>1. The right answer is “{item.q.options[item.q.correctIndex]}”.</Text>
      {concept && (
        <Text style={styles.tutorStep}>
          2. {concept.title}: {concept.summary}
        </Text>
      )}
      {moments.map((m) => (
        <Pressable
          key={m.start}
          style={styles.moment}
          onPress={() => router.push({ pathname: '/lecture/[id]', params: { id: lecture!.id, tab: 'transcript', t: String(m.start) } } as any)}
        >
          <Ionicons name="play-circle-outline" size={16} color={colors['accent-text']} />
          <Text style={styles.momentText} numberOfLines={3}>
            {formatClock(m.start)} “{m.text}”
          </Text>
        </Pressable>
      ))}
      {ai.text ? (
        <View style={styles.aiBox}>
          <MarkdownText text={ai.text} style={styles.tutorStep} />
          <ReportAnswer text={ai.text} surface="chat" refId={item.source.id} />
        </View>
      ) : ai.busy ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <ActivityIndicator size="small" color={colors.text} />
          <Text style={styles.tutorStep}>Zuri is explaining…</Text>
        </View>
      ) : (
        <Pressable onPress={explainWithAI} style={styles.aiBtn} accessibilityRole="button">
          <Ionicons name="sparkles-outline" size={15} color={colors.text} />
          <Text style={styles.aiBtnText}>{ai.error ? 'Try again' : 'Explain it with Zuri'}</Text>
        </Pressable>
      )}
      {!!ai.error && <Text style={styles.aiError}>{ai.error}</Text>}
      <Pressable onPress={() => router.push({ pathname: '/ask', params: { courseId: item.source.courseId ?? '', q: item.concept ?? item.q.question } } as any)}>
        <Text style={styles.askMore}>Ask more about this →</Text>
      </Pressable>
    </View>
  );
}

function Completion({
  answers,
  seconds,
  before,
  params,
}: {
  answers: Answer[];
  seconds: number;
  before: Map<string, MasteryLevel>;
  params: { courseId?: string; concept?: string; mode?: string };
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { events } = useProgress();
  const qs = answers.filter((a) => a.item.kind === 'question');
  const cards = answers.filter((a) => a.item.kind === 'card');
  const right = qs.filter((a) => a.correct).length;
  const known = cards.filter((a) => a.correct).length;

  const after = useMemo(() => {
    const m = new Map<string, MasteryLevel>();
    const ids = Array.from(new Set(answers.map((a) => a.item.source.courseId).filter(Boolean))) as string[];
    ids.forEach((cid) => courseMastery(cid, lectures, materials, events).forEach((c) => m.set(c.concept.toLowerCase(), c.level)));
    return m;
  }, [events]);
  const practised = Array.from(new Set(answers.map((a) => a.item.concept).filter(Boolean))) as string[];
  const rank: Record<MasteryLevel, number> = { new: 0, weak: 1, developing: 2, strong: 3 };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: 40 }]}>
        <View style={styles.doneBadge}>
          <Ionicons name="trophy-outline" size={32} color={colors['accent-text']} />
        </View>
        <Text style={styles.doneTitle}>Session complete</Text>
        <Text style={styles.doneSub}>{formatClock(seconds)} · {answers.length} items</Text>

        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statN}>
              {right}/{qs.length}
            </Text>
            <Text style={styles.statL}>questions right</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statN}>
              {known}/{cards.length}
            </Text>
            <Text style={styles.statL}>flashcards known</Text>
          </View>
        </View>

        {practised.length > 0 && (
          <>
            <Text style={styles.section}>Topics practised</Text>
            <View style={styles.cardList}>
              {practised.map((c, i) => {
                const b = before.get(c.toLowerCase()) ?? 'new';
                const a = after.get(c.toLowerCase()) ?? 'new';
                const up = rank[a] > rank[b];
                const down = rank[a] < rank[b];
                return (
                  <View key={c} style={[styles.topicRow, i > 0 && styles.topicBorder]}>
                    <Text style={styles.topicName}>{c}</Text>
                    <Text style={styles.topicLevel}>
                      {b === a ? LEVEL_LABEL[a] : `${LEVEL_LABEL[b]} → ${LEVEL_LABEL[a]}`}
                    </Text>
                    {up && <Ionicons name="arrow-up-circle" size={18} color={colors.success} accessibilityLabel="Improved" />}
                    {down && <Ionicons name="arrow-down-circle" size={18} color={colors.danger} accessibilityLabel="Dropped" />}
                  </View>
                );
              })}
            </View>
          </>
        )}

        <View style={{ gap: 10, marginTop: 24 }}>
          <Pressable
            style={styles.primary}
            onPress={() => router.replace({ pathname: '/study/session', params: { courseId: params.courseId ?? '', mode: 'weak' } } as any)}
          >
            <Text style={styles.primaryText}>Review weak topics</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={() => router.replace('/study' as Href)}>
            <Text style={styles.secondaryText}>Back to study</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  aiBox: { backgroundColor: lightColors['surface-raised'], borderRadius: radius.md, padding: space[3] },
  aiBtn: { flexDirection: 'row', alignItems: 'center', gap: space[2], alignSelf: 'flex-start', backgroundColor: lightColors['surface-raised'], borderRadius: radius.md, paddingHorizontal: space[3], minHeight: 48 },
  aiBtnText: { ...t.type.caption, color: t.colors.text },
  aiError: { ...t.type.caption, color: t.colors.danger },
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: t.space[5] },
  timer: { ...t.type.subhead, color: t.colors.text, fontVariant: ['tabular-nums'] },
  count: { ...t.type.caption, color: t.colors['text-subtle'], minWidth: 24, textAlign: 'right' },
  progress: { height: 4, backgroundColor: t.colors['surface-sunken'], marginHorizontal: t.space[5], borderRadius: 2, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: t.colors.accent },
  scroll: { padding: t.space[5], paddingBottom: t.space[8], maxWidth: 600, width: '100%', alignSelf: 'center' },
  eyebrow: { ...t.type.eyebrow, color: t.colors['accent-text'], marginBottom: t.space[2], marginTop: t.space[2] },
  question: { ...t.type['title-2'], color: t.colors.text, marginBottom: t.space[5] },
  option: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, borderWidth: 1.5, borderColor: t.colors.border, padding: t.space[4], boxShadow: t.shadows.card },
  optionSel: { borderColor: t.colors.primary },
  optionRight: { borderColor: t.colors.success, backgroundColor: t.colors['success-container'] },
  optionWrong: { borderColor: t.colors.danger, backgroundColor: t.colors['danger-container'] },
  optionText: { ...t.type.subhead, flex: 1, color: t.colors.text },
  feedback: { borderRadius: t.radius.md, padding: t.space[4], marginTop: t.space[4] },
  feedbackTitle: { ...t.type.subhead, marginBottom: t.space[1] },
  feedbackText: { ...t.type.footnote, color: t.colors['text-muted'] },
  explainBtn: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], alignSelf: 'flex-start', marginTop: t.space[3], backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.md, paddingHorizontal: t.space[3], paddingVertical: t.space[2] },
  explainText: { ...t.type.caption, color: t.colors.text },
  tutor: { marginTop: t.space[3], gap: t.space[2] },
  tutorStep: { ...t.type.footnote, color: t.colors.text },
  moment: { flexDirection: 'row', gap: t.space[2], backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.md, padding: t.space[3] },
  momentText: { ...t.type.footnote, flex: 1, color: t.colors['text-muted'], fontStyle: 'italic' },
  askMore: { ...t.type.caption, color: t.colors['accent-text'], marginTop: 2 },
  card: { minHeight: 240, borderRadius: t.radius.lg, backgroundColor: t.colors['surface-raised'], padding: t.space[6], justifyContent: 'center' , boxShadow: t.shadows.card },
  cardFlipped: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  cardTag: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginBottom: t.space[3] },
  cardText: { ...t.type['title-2'], color: t.colors.text },
  rateHint: { ...t.type.subhead, color: t.colors['text-subtle'], textAlign: 'center', marginTop: t.space[4] },
  footer: { padding: t.space[4], paddingHorizontal: t.space[5], borderTopWidth: 1, borderTopColor: t.colors.border },
  primary: { height: 52, borderRadius: t.radius.md, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { ...t.type.subhead, color: t.colors['on-primary'] },
  secondary: { height: 52, borderRadius: t.radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors['surface-raised'] , boxShadow: t.shadows.card },
  secondaryText: { ...t.type.subhead, color: t.colors.text },
  doneBadge: { width: 72, height: 72, borderRadius: t.radius.full, backgroundColor: t.colors.tint, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: t.space[4] },
  doneTitle: { ...t.type['title-1'], color: t.colors.text, textAlign: 'center' },
  doneSub: { ...t.type.footnote, color: t.colors['text-subtle'], textAlign: 'center', marginTop: t.space[1] },
  stats: { flexDirection: 'row', gap: t.space[3], marginTop: t.space[6] },
  stat: { flex: 1, backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4], alignItems: 'center' , boxShadow: t.shadows.card },
  statN: { ...t.type['title-1'], color: t.colors.text },
  statL: { ...t.type.caption, color: t.colors['text-subtle'] },
  section: { ...t.type['title-2'], color: t.colors.text, marginTop: t.space[6], marginBottom: t.space[2] },
  cardList: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, paddingHorizontal: t.space[4] , boxShadow: t.shadows.card },
  topicRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], paddingVertical: t.space[3] },
  topicBorder: { borderTopWidth: 1, borderTopColor: t.colors.border },
  topicName: { ...t.type.subhead, flex: 1, color: t.colors.text },
  topicLevel: { ...t.type.caption, color: t.colors['text-muted'] },
}));
