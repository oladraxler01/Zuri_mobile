import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Pressable,
  ScrollView,
  TextInput,
  StatusBar,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type TextInputKeyPressEvent,
} from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { useResearch } from '@/context/research-context';
import { answerLocally, buildAssistantContext, summaryAnswer, type AssistantData } from '@/utils/assistant';
import { framedQuestion, freshIfRepeated, isAboutSchedule, looksLikeRefusal, researchSources, type ChatMode } from '@/utils/unified-chat';
import { queryTerms, searchSources, type SourceHit } from '@/utils/source-search';
import { askZuriStream, searchMaterial, type ConversationSave } from '@/services/ai-api';
import { chatWithCoursePartner } from '@/services/academic-api';
import { MarkdownText } from '@/components/markdown-text';
import { AIQuotaNote } from '@/components/ai-quota-note';
import { AnswerBlock, QuestionBubble } from '@/components/chat/answer';
import { TypingDots } from '@/components/chat/typing-dots';
import { BottomSheet, Chip, Text, haptics, makeStyles, useTheme } from '@/theme';
import { useConversations } from '@/context/conversations-context';
import { useNetwork } from '@/context/network-context';
import { useFlag } from '@/services/feature-flags';
import { voiceAvailable } from '@/services/voice/native';

type Msg = import('@/context/conversations-context').ChatMessage;

/** One-tap follow-ups under the latest answer (study moves, not generic chat). */
const FOLLOW_UPS = ['Explain it more simply', 'Give me an example', 'Quiz me on this'];
/** How close to the bottom (px) still counts as "following" the answer. */
const PIN_SLACK = 96;

/**
 * Ask Zuri: the one chat in the app (see src/utils/unified-chat.ts). Every "Ask"
 * button and the round Zuri button open it.
 *
 * Mode "My notes": answered from the student's lectures and documents first, then general
 * knowledge when they don't cover it (labelled).
 * Mode "Everything": also their classes, tests, deadlines and recordings (answered on the
 * phone when it can), their research projects, and general knowledge.
 * Narrow it to one course (?courseId), one document (?materialId) or one research
 * project (?projectId). The passages used are shown under each answer.
 *
 * Layout follows today's AI chat apps: answers full width, a composer that grows,
 * Stop while it writes, follow-up chips, and the thread only follows new text while
 * you're at the bottom (a button brings you back).
 */
export default function AskScreen() {
  const params = useLocalSearchParams<{
    courseId?: string;
    materialId?: string;
    projectId?: string;
    mode?: ChatMode;
    q?: string;
    conversationId?: string;
  }>();
  const styles = useStyles();
  const { colors, size } = useTheme();
  const convs = useConversations();
  const { isOnline } = useNetwork();
  const voiceOn = useFlag('voice_chat_v1') && voiceAvailable();
  const existing = params.conversationId ? convs.get(params.conversationId) : undefined;
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const { materials, getMaterial } = useMaterials();
  const { assessments } = usePlanner();
  const research = useResearch();
  const scrollRef = useRef<ScrollViewInstance>(null);
  const scheduleData: AssistantData = useMemo(
    () => ({ courses: state.courses, timetable: state.timetable, assessments, lectures }),
    [state.courses, state.timetable, assessments, lectures]
  );

  const materialId = existing?.scope.materialId ?? params.materialId;
  const material = materialId ? getMaterial(materialId) : undefined;
  const [courseId, setCourseId] = useState<string | null>(existing?.scope.courseId ?? (params.courseId || null));
  const [projectId, setProjectId] = useState<string | null>(existing?.scope.projectId ?? (params.projectId || null));
  const project = projectId ? research.projects.find((p) => p.id === projectId) : undefined;
  const [mode, setMode] = useState<ChatMode>(existing?.scope.mode ?? params.mode ?? (materialId ? 'notes' : 'everything'));
  const everything = mode === 'everything' && !material && !project;
  const [input, setInput] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>(existing?.messages ?? []);
  const [convId, setConvId] = useState<string | undefined>(existing?.id);
  const saved = convId ? convs.get(convId)?.saved : false;
  const [scopeOpen, setScopeOpen] = useState(false);

  /** idle → searching (gathering passages) → writing (tokens arriving) */
  const [phase, setPhase] = useState<'idle' | 'searching' | 'writing'>('idle');
  const thinking = phase !== 'idle';
  /** The course study partner's session, so it remembers this conversation. */
  const partnerSession = useRef<string | undefined>(undefined);
  /** The answer so far while it streams in. */
  const [liveText, setLiveText] = useState('');
  /** Stops the answer being written (Stop button, new chat, leaving the screen). */
  const abortRef = useRef<AbortController | null>(null);
  /** Bumped by every new question and new chat: a finished answer only lands in the chat it belongs to. */
  const runRef = useRef(0);
  const mounted = useRef(true);
  /** Follow new text only while the student is at the bottom. */
  const pinned = useRef(true);
  const [atBottom, setAtBottom] = useState(true);

  useEffect(
    () => () => {
      mounted.current = false;
      abortRef.current?.abort();
    },
    []
  );

  // Opened from history before the saved chats had loaded (cold start, notification): fill in when they arrive.
  useEffect(() => {
    if (existing && !convId && !msgs.length) {
      setMsgs(existing.messages);
      setConvId(existing.id);
      if (existing.scope.courseId) setCourseId(existing.scope.courseId);
      if (existing.scope.projectId) setProjectId(existing.scope.projectId);
      if (existing.scope.mode) setMode(existing.scope.mode);
    }
  }, [existing?.id]);

  const courseCode = courseId ? state.courses.find((c) => c.id === courseId)?.code ?? 'This course' : null;
  const scopeShort = material
    ? material.analysis?.title ?? material.name
    : project
      ? project.title
      : `${courseCode ?? 'All courses'} · ${mode === 'notes' ? 'My notes' : 'Everything'}`;

  const sourceCount = useMemo(() => {
    if (material) return 1;
    const l = lectures.filter((x) => x.analysis && (!courseId || x.courseId === courseId)).length;
    const m = materials.filter((x) => x.analysis && (!courseId || x.courseId === courseId)).length;
    return l + m;
  }, [lectures, materials, courseId, material]);

  /** Starter cards for an empty chat: what they can actually ask about. */
  const starters = useMemo((): { text: string; icon: React.ComponentProps<typeof Ionicons>['name'] }[] => {
    if (project) {
      return [project.question, ...project.keywords.map((k) => `What do the sources say about ${k}?`)]
        .filter(Boolean)
        .slice(0, 4)
        .map((text) => ({ text: text as string, icon: 'library-outline' }));
    }
    const pool = material
      ? material.analysis?.concepts ?? []
      : [
          ...lectures.filter((l) => !courseId || l.courseId === courseId).flatMap((l) => l.analysis?.concepts ?? []),
          ...materials.filter((m) => !courseId || m.courseId === courseId).flatMap((m) => m.analysis?.concepts ?? []),
        ];
    const concepts = Array.from(new Set(pool.map((c) => c.title)))
      .slice(0, 4)
      .map((t) => ({ text: `Explain ${t.toLowerCase()}`, icon: 'bulb-outline' as const }));
    const schedule = [
      { text: 'What classes do I have today?', icon: 'calendar-outline' as const },
      { text: 'What’s due this week?', icon: 'checkbox-outline' as const },
    ];
    const general = material
      ? [{ text: 'Summarise this document', icon: 'document-text-outline' as const }]
      : [{ text: 'Make me a revision plan for this week', icon: 'time-outline' as const }];
    return (everything ? [...schedule, ...concepts.slice(0, 1), ...general] : [...concepts, ...general]).slice(0, 4);
  }, [lectures, materials, courseId, material, project, everything]);

  /** Context for the AI: the best local passages, plus the user's own processed server materials. */
  const gatherSources = async (q: string): Promise<{ hits: SourceHit[]; chunks: string[] }> => {
    const style = state.preferences.aiAnswerStyle === 'concise' ? 2 : 4;
    if (project) {
      // One research project: its papers, saved evidence and notes.
      const top = researchSources(q, research.projects, research.projectPapers, { projectId: project.id, limit: 5 });
      return { hits: top, chunks: top.map((h) => `${h.location}: ${h.text}`) };
    }
    const hits = searchSources(q, { lectures, materials }, { courseId: courseId ?? undefined, materialId: material?.id }, style);

    // One document: ask the server for its best-matching passages.
    if (material?.serverId && material.analysis?.source === 'server') {
      try {
        const found = await searchMaterial(material.serverId, q, 4);
        found.forEach((c, i) =>
          hits.push({
            kind: 'material',
            id: material.id,
            title: material.analysis?.title ?? material.name,
            courseCode: material.courseCode,
            location: c.heading || (typeof c.chunk_index === 'number' ? `Part ${c.chunk_index + 1}` : `Passage ${i + 1}`),
            text: c.text.length > 600 ? `${c.text.slice(0, 600).trim()}…` : c.text,
            score: 10 - i,
          })
        );
      } catch {
        // Fall back to the summary below.
      }
      if (!hits.length && material.analysis?.summary) {
        hits.push({ kind: 'material', id: material.id, title: material.analysis.title, courseCode: material.courseCode, location: 'Summary', text: material.analysis.summary, score: 1 });
      }
    } else if (!material) {
      // Everything / one course: add the summaries of the user's processed documents that match the question.
      const terms = queryTerms(q);
      materials
        .filter((m) => m.analysis?.source === 'server' && m.analysis.summary && (!courseId || m.courseId === courseId))
        .map((m) => {
          const hay = `${m.analysis!.title} ${m.analysis!.summary} ${m.analysis!.concepts.map((c) => `${c.title} ${c.summary}`).join(' ')}`.toLowerCase();
          return { m, score: terms.filter((t) => hay.includes(t)).length };
        })
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 2)
        .forEach(({ m, score }) =>
          hits.push({ kind: 'material', id: m.id, title: m.analysis!.title, courseCode: m.courseCode, location: 'Summary', text: m.analysis!.summary, score })
        );
    }

    if (everything) {
      // Their research projects too.
      hits.push(...researchSources(q, research.projects, research.projectPapers, { limit: 2 }));
      hits.sort((a, b) => b.score - a.score);
    }

    // Everything: the first passage is their schedule, so 4 are left for sources (the AI takes 5).
    const top = hits.slice(0, everything ? 4 : 5);
    const chunks = top.map((h) => `${h.title}${h.courseCode ? ` (${h.courseCode})` : ''}, ${h.location}:\n${h.text}`);
    // Their schedule only for questions about it: with any passage attached, the server
    // refuses questions the passages don't cover.
    if (everything && isAboutSchedule(q)) chunks.unshift(buildAssistantContext(scheduleData));
    return { hits: top, chunks };
  };

  const scrollToEnd = (animated = true) => setTimeout(() => scrollRef.current?.scrollToEnd({ animated }), 50);

  /** `base`: the messages to continue from (Try again passes the chat without the failed turn). */
  const ask = async (text?: string, base: Msg[] = msgs) => {
    const q = (text ?? input).trim();
    if (!q || thinking) return;
    haptics.light();
    const run = ++runRef.current;
    const live = () => mounted.current && run === runRef.current;
    const controller = new AbortController();
    abortRef.current = controller;

    const userMsg: Msg = { role: 'user', text: q };
    const history = base.filter((m) => !m.failed).map((m) => ({ role: m.role, content: m.text }));
    setMsgs([...base, userMsg]);
    setInput('');
    setPhase('searching');
    pinned.current = true;
    scrollToEnd();

    let hits: SourceHit[] = [];
    let chunks: string[] = [];
    try {
      ({ hits, chunks } = await gatherSources(q));
    } catch {
      // No passages: the AI still answers from general knowledge below.
    }
    let reply: Msg | null = null;
    // The chat's id is fixed before the AI call, so the server can save the turn under it.
    const id = convId ?? convs.newId();
    const scope = { courseId: courseId ?? undefined, materialId: material?.id, projectId: project?.id, mode };
    let serverSaved = false;
    let retried = false;
    const save: ConversationSave = {
      conversation: { client_id: id, user_text: q, scope, ...(hits.length ? { sources: hits } : {}) },
      onSaved: (serverId) => {
        serverSaved = true;
        convs.noteServerId(id, serverId);
      },
    };

    // Everything: questions about their own day are answered on the phone, straight away.
    if (everything && !hits.length) {
      const local = answerLocally(q, scheduleData);
      if (local) reply = { role: 'zuri', text: local };
    }
    // Nothing in their notes matches: answer from general knowledge, and say so (BUG-001).
    const notesLabel = `Your ${material ? 'document doesn’t' : courseId ? 'notes for this course don’t' : 'notes don’t'} cover this, so here’s a general answer:\n\n`;

    // A catalogue course has a study partner on the server that knows its syllabus,
    // your weak topics and past chats, and can reply with flashcards, a quiz or a concept card.
    const partnerCourse = !reply && !material && !project && courseId ? state.courses.find((c) => c.id === courseId && c.catalogue && c.serverId) : undefined;
    if (partnerCourse) {
      try {
        const res = await chatWithCoursePartner(partnerCourse.serverId!, {
          message: q,
          session_id: partnerSession.current,
          history: history.slice(-6).map((h) => ({ role: h.role === 'zuri' ? 'assistant' : 'user', content: h.content })),
        });
        partnerSession.current = res.session_id;
        reply = {
          role: 'zuri',
          text: res.message,
          sources: hits.length ? hits : undefined,
          widget: res.widget_type && res.widget_data ? { type: res.widget_type, data: res.widget_data } : undefined,
          citations: res.provenance_citations?.length ? res.provenance_citations : undefined,
        };
      } catch {
        // Fall back to the general assistant below.
      }
    }

    if (!reply && controller.signal.aborted) {
      reply = { role: 'zuri', text: '', stopped: true };
    } else if (!reply) {
      try {
        const earlier = base.filter((m) => m.role === 'user').map((m) => m.text);
        const question = freshIfRepeated(framedQuestion(q, { mode, project, hasSources: hits.length > 0 }), earlier);
        const onText = (soFar: string) => {
          if (!live()) return;
          setPhase('writing');
          setLiveText(soFar);
          if (pinned.current) scrollRef.current?.scrollToEnd({ animated: false });
        };
        let answer = await askZuriStream(question, chunks, history, onText, convId, save, controller.signal);
        let general = !project && mode === 'notes' && !chunks.length;
        // The server refused because the passages don't cover it: ask again without them.
        if (!controller.signal.aborted && !project && chunks.length && looksLikeRefusal(answer)) {
          if (live()) setLiveText('');
          // Without the earlier turns too: an earlier answer built on the passages can
          // make the AI refuse again.
          // Not saved by the server: the turn above already holds the question; the answer is appended later.
          answer = await askZuriStream(question, [], [], onText, undefined, undefined, controller.signal);
          general = true;
          retried = true;
        }
        const stopped = controller.signal.aborted;
        reply = general
          ? { role: 'zuri', text: `${hits.length || mode === 'notes' ? notesLabel : ''}${answer}`, stopped }
          : { role: 'zuri', text: answer, sources: hits.length ? hits : undefined, stopped };
      } catch (e) {
        const why = e instanceof Error && e.message ? e.message : 'Zuri’s AI isn’t available right now.';
        const offline = !isOnline ? 'You’re offline. ' : '';
        reply = hits.length
          ? { role: 'zuri', text: `${offline}${why}\n\nHere’s what your ${hits.length === 1 ? 'source says' : 'sources say'} meanwhile:`, sources: hits, failed: true }
          : { role: 'zuri', text: `${offline}${why}`, failed: true };
      }
    }

    const final: Msg = reply ?? { role: 'zuri', text: 'Zuri’s AI isn’t available right now. Try again in a moment.', failed: true };
    // Messages the AI chat already saved on the server aren't sent again; the rest are (answers made on the
    // phone, the course partner's, errors, and the answer after a refusal).
    const turn: Msg[] = [
      serverSaved ? { ...userMsg, synced: true } : userMsg,
      serverSaved && !retried ? { ...final, synced: true } : final,
    ];
    // Every chat is kept in history (even if they left or started a new chat meanwhile); star it to save it.
    if (convId) convs.append(convId, turn);
    else {
      const newId = convs.start(scope, turn, id);
      if (live()) setConvId(newId);
    }
    if (abortRef.current === controller) abortRef.current = null;
    if (!live()) return;
    setMsgs((m) => [...m, final]);
    setPhase('idle');
    setLiveText('');
    if (pinned.current) scrollToEnd();
  };

  const stop = () => {
    haptics.light();
    abortRef.current?.abort();
  };

  /** "Try again" on a failed answer: drop it and ask the same question again. */
  const retry = (index: number) => {
    const q = index - 1;
    if (thinking || q < 0 || msgs[q]?.role !== 'user') return;
    ask(msgs[q].text, msgs.slice(0, q));
  };

  // A question passed in (e.g. from an assignment) is asked straight away.
  useEffect(() => {
    if (params.q && !existing) ask(params.q);
  }, []);

  const newChat = () => {
    abortRef.current?.abort();
    runRef.current++;
    setMsgs([]);
    setConvId(undefined);
    setPhase('idle');
    setLiveText('');
    partnerSession.current = undefined;
    pinned.current = true;
    setAtBottom(true);
  };

  /** Changing what Zuri uses mid-chat starts a new chat, so answers never mix scopes. */
  const changeScope = (next: { courseId?: string | null; mode?: ChatMode }) => {
    if (msgs.length) newChat();
    if (next.courseId !== undefined) setCourseId(next.courseId);
    if (next.mode) setMode(next.mode);
    partnerSession.current = undefined;
  };

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    const near = contentOffset.y + layoutMeasurement.height >= contentSize.height - PIN_SLACK;
    pinned.current = near;
    if (near !== atBottom) setAtBottom(near);
  };

  // Web: Enter sends, Shift+Enter makes a new line.
  const onKeyPress = (e: TextInputKeyPressEvent) => {
    const ne = e.nativeEvent as TextInputKeyPressEvent['nativeEvent'] & { shiftKey?: boolean };
    if (Platform.OS === 'web' && ne.key === 'Enter' && !ne.shiftKey) {
      (e as unknown as { preventDefault?: () => void }).preventDefault?.();
      ask();
    }
  };

  const canSend = !!input.trim() && !thinking;
  const lastIndex = msgs.length - 1;
  const lastIsAnswer = lastIndex >= 0 && msgs[lastIndex].role === 'zuri' && !msgs[lastIndex].failed;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as Href))}
          hitSlop={12}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Close"
        >
          <Ionicons name="close" size={size['icon-lg']} color={colors.text} />
        </Pressable>
        <View style={styles.titleWrap}>
          <Text variant="headline">Ask Zuri</Text>
          <Text variant="caption" color="text-subtle" numberOfLines={1}>
            {scopeShort}
          </Text>
        </View>
        <View style={styles.topActions}>
          {convId && (
            <Pressable
              onPress={() => convs.toggleSaved(convId)}
              hitSlop={8}
              style={styles.iconBtn}
              accessibilityRole="button"
              accessibilityLabel={saved ? 'Unsave conversation' : 'Save conversation'}
              accessibilityState={{ selected: !!saved }}
            >
              <Ionicons name={saved ? 'star' : 'star-outline'} size={size['icon-md']} color={saved ? colors['accent-text'] : colors.text} />
            </Pressable>
          )}
          <Pressable onPress={() => router.push('/ask-history' as Href)} hitSlop={8} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel="Conversation history">
            <Ionicons name="time-outline" size={size['icon-md']} color={colors.text} />
          </Pressable>
          <Pressable
            onPress={newChat}
            disabled={!msgs.length}
            hitSlop={8}
            style={[styles.iconBtn, !msgs.length && styles.dim]}
            accessibilityRole="button"
            accessibilityLabel="New conversation"
            accessibilityState={{ disabled: !msgs.length }}
          >
            <Ionicons name="create-outline" size={size['icon-md']} color={colors.text} />
          </Pressable>
        </View>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={{ flex: 1 }}>
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.thread}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            onScroll={onScroll}
            scrollEventThrottle={64}
          >
            {msgs.length === 0 && !thinking && (
              <View style={styles.empty}>
                <View style={styles.emptyMark}>
                  <Ionicons name="sparkles" size={size['icon-lg']} color={colors['on-tint']} />
                </View>
                <Text variant="title-1" style={styles.center}>
                  {project ? 'Ask your sources' : material ? 'Ask about this document' : 'What do you want to understand?'}
                </Text>
                <Text variant="callout" color="text-muted" style={styles.center}>
                  {project
                    ? 'Zuri answers only from this project’s papers, evidence and notes, and cites each one.'
                    : material
                      ? 'Zuri answers from this document and shows the passages it used.'
                      : everything
                        ? `Zuri knows your notes, classes, deadlines and research${sourceCount ? ` (${sourceCount} ${sourceCount === 1 ? 'note' : 'notes'})` : ''}, and shows its sources.`
                        : `Zuri answers from your lectures and notes first${sourceCount ? ` (${sourceCount} ${sourceCount === 1 ? 'note' : 'notes'})` : ''}, and says when it uses general knowledge.`}
                </Text>

                {everything && (
                  <View style={styles.today}>
                    <View style={styles.todayHead}>
                      <Ionicons name="today-outline" size={size['icon-sm']} color={colors['text-muted']} />
                      <Text variant="eyebrow" color="text-muted">
                        TODAY
                      </Text>
                    </View>
                    <MarkdownText text={summaryAnswer(scheduleData).replace(/\p{Extended_Pictographic}️?\s*/gu, '')} style={styles.todayText} />
                  </View>
                )}

                {starters.length > 0 && (
                  <View style={styles.starters}>
                    {starters.map((s) => (
                      <Pressable
                        key={s.text}
                        onPress={() => ask(s.text)}
                        style={({ pressed }) => [styles.starter, pressed && styles.pressed]}
                        accessibilityRole="button"
                        accessibilityLabel={`Ask: ${s.text}`}
                      >
                        <Ionicons name={s.icon} size={size['icon-md']} color={colors['text-muted']} />
                        <Text variant="subhead" style={{ flex: 1 }} numberOfLines={2}>
                          {s.text}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                )}
              </View>
            )}

            {msgs.map((m, i) =>
              m.role === 'user' ? (
                <QuestionBubble key={`m${i}`} text={m.text} />
              ) : (
                <AnswerBlock key={`m${i}`} msg={m} onRetry={m.failed ? () => retry(i) : undefined} />
              )
            )}

            {thinking &&
              (liveText ? (
                <View accessibilityLiveRegion="polite">
                  <AnswerBlock msg={{ text: liveText }} streaming />
                </View>
              ) : (
                <TypingDots label={phase === 'searching' && !project ? 'Looking through your notes' : 'Writing an answer'} />
              ))}

            {lastIsAnswer && !thinking && (
              <View style={styles.followUps}>
                {FOLLOW_UPS.map((f) => (
                  <Pressable
                    key={f}
                    onPress={() => ask(f)}
                    style={({ pressed }) => [styles.followUp, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`Ask: ${f}`}
                  >
                    <Ionicons name="return-down-forward" size={size['icon-sm']} color={colors['text-muted']} />
                    <Text variant="subhead" color="text-muted">
                      {f}
                    </Text>
                  </Pressable>
                ))}
              </View>
            )}
          </ScrollView>

          {!atBottom && msgs.length > 0 && (
            <Pressable
              onPress={() => {
                pinned.current = true;
                setAtBottom(true);
                scrollToEnd();
              }}
              style={styles.jump}
              accessibilityRole="button"
              accessibilityLabel="Jump to the latest message"
            >
              <Ionicons name="arrow-down" size={size['icon-md']} color={colors.text} />
            </Pressable>
          )}
        </View>

        <View style={styles.composerWrap}>
          <View style={styles.composer}>
            {project ? (
              <View style={styles.scopeRow}>
                <Chip label={`Project: ${project.title.slice(0, 28)}`} icon="close" selected onPress={() => setProjectId(null)} />
              </View>
            ) : !material ? (
              <Pressable
                onPress={() => setScopeOpen(true)}
                style={styles.scopePill}
                accessibilityRole="button"
                accessibilityLabel={`What Zuri uses: ${scopeShort}. Change`}
                hitSlop={{ top: 8, bottom: 8 }}
              >
                <Ionicons name={everything ? 'globe-outline' : 'book-outline'} size={size['icon-sm']} color={colors['on-tint']} />
                <Text variant="caption" color="on-tint" numberOfLines={1}>
                  {scopeShort}
                </Text>
                <Ionicons name="chevron-down" size={size['icon-sm']} color={colors['on-tint']} />
              </Pressable>
            ) : (
              <View style={styles.scopePill}>
                <Ionicons name="document-text-outline" size={size['icon-sm']} color={colors['on-tint']} />
                <Text variant="caption" color="on-tint" numberOfLines={1}>
                  {scopeShort}
                </Text>
              </View>
            )}
            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                placeholder={msgs.length ? 'Ask a follow-up' : 'Ask anything about your studies'}
                placeholderTextColor={colors['text-subtle']}
                value={input}
                onChangeText={setInput}
                onKeyPress={onKeyPress}
                multiline
                maxLength={4000}
                accessibilityLabel="Your question"
              />
              {thinking ? (
                <Pressable onPress={stop} style={[styles.send, styles.stop]} accessibilityRole="button" accessibilityLabel="Stop the answer" hitSlop={4}>
                  <Ionicons name="stop" size={size['icon-sm']} color={colors.text} />
                </Pressable>
              ) : voiceOn && !input.trim() ? (
                <Pressable
                  onPress={() => router.push('/voice' as Href)}
                  style={styles.send}
                  accessibilityRole="button"
                  accessibilityLabel="Talk to Zuri"
                  accessibilityHint="Opens a hands-free voice conversation"
                  hitSlop={4}
                >
                  <Ionicons name="mic" size={size['icon-md']} color={colors['on-primary']} />
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => ask()}
                  disabled={!canSend}
                  style={[styles.send, !canSend && styles.sendOff]}
                  accessibilityRole="button"
                  accessibilityLabel="Send"
                  accessibilityState={{ disabled: !canSend }}
                  hitSlop={4}
                >
                  <Ionicons name="arrow-up" size={size['icon-md']} color={canSend ? colors['on-primary'] : colors['text-subtle']} />
                </Pressable>
              )}
            </View>
          </View>
          <View style={styles.footRow}>
            <Text variant="caption" color="text-subtle">
              Zuri can make mistakes. Check important facts.
            </Text>
          </View>
          <AIQuotaNote />
        </View>
      </KeyboardAvoidingView>

      <BottomSheet visible={scopeOpen} onDismiss={() => setScopeOpen(false)} title="What should Zuri use?" primary={{ label: 'Done', onPress: () => setScopeOpen(false) }}>
        <View style={{ gap: 16 }}>
          <View style={{ gap: 8 }}>
            {(
              [
                { key: 'everything', label: 'Everything', hint: 'Your notes, classes, deadlines, research and general knowledge', icon: 'globe-outline' },
                { key: 'notes', label: 'My notes', hint: 'Your lectures and documents first; general knowledge only when they don’t cover it', icon: 'book-outline' },
              ] as const
            ).map((o) => (
              <Pressable
                key={o.key}
                onPress={() => changeScope({ mode: o.key })}
                style={[styles.option, mode === o.key && styles.optionOn]}
                accessibilityRole="radio"
                accessibilityState={{ selected: mode === o.key }}
              >
                <Ionicons name={o.icon} size={size['icon-md']} color={colors.text} />
                <View style={{ flex: 1 }}>
                  <Text variant="headline">{o.label}</Text>
                  <Text variant="footnote" color="text-muted">
                    {o.hint}
                  </Text>
                </View>
                {mode === o.key && <Ionicons name="checkmark-circle" size={size['icon-md']} color={colors.primary} />}
              </Pressable>
            ))}
          </View>
          {state.courses.length > 0 && (
            <View style={{ gap: 8 }}>
              <Text variant="eyebrow" color="text-muted">
                COURSE
              </Text>
              <View style={styles.courseChips}>
                <Chip label="All courses" role="radio" selected={!courseId} onPress={() => changeScope({ courseId: null })} />
                {state.courses.map((c) => (
                  <Chip key={c.id} label={c.code} role="radio" selected={courseId === c.id} onPress={() => changeScope({ courseId: c.id })} />
                ))}
              </View>
            </View>
          )}
          {msgs.length > 0 && (
            <Text variant="footnote" color="text-subtle">
              Changing this starts a new chat. This one stays in your history.
            </Text>
          )}
        </View>
      </BottomSheet>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: t.space[2],
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
  },
  iconBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  dim: { opacity: 0.4 },
  titleWrap: { flex: 1, alignItems: 'center', paddingHorizontal: t.space[2] },
  topActions: { flexDirection: 'row', alignItems: 'center' },
  thread: {
    paddingHorizontal: t.space[5],
    paddingTop: t.space[5],
    paddingBottom: t.space[6],
    gap: t.space[5],
    maxWidth: 760,
    width: '100%',
    alignSelf: 'center',
    flexGrow: 1,
  },
  empty: { flexGrow: 1, justifyContent: 'center', gap: t.space[3], paddingVertical: t.space[6] },
  emptyMark: {
    width: 48,
    height: 48,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: t.space[1],
  },
  center: { textAlign: 'center' },
  today: {
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: t.space[4],
    gap: t.space[2],
    marginTop: t.space[3],
  },
  todayHead: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  todayText: { ...t.type.callout, color: t.colors.text },
  starters: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2], marginTop: t.space[2] },
  starter: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: t.space[3],
  },
  pressed: { opacity: 0.75 },
  followUps: { gap: t.space[2], alignItems: 'flex-start' },
  followUp: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    minHeight: 40,
    paddingHorizontal: t.space[3],
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors['surface-raised'],
  },
  jump: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: t.space[3],
    width: 40,
    height: 40,
    borderRadius: t.radius.full,
    backgroundColor: t.colors['surface-raised'],
    borderWidth: 1,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: t.shadows.raised,
  },
  composerWrap: { paddingHorizontal: t.space[3], paddingTop: t.space[2], maxWidth: 760, width: '100%', alignSelf: 'center' },
  composer: {
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    paddingHorizontal: t.space[3],
    paddingTop: t.space[2],
    paddingBottom: t.space[2],
    gap: t.space[1],
    boxShadow: t.shadows.card,
  },
  scopeRow: { flexDirection: 'row' },
  scopePill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: t.space[1],
    maxWidth: '100%',
    minHeight: 28,
    paddingHorizontal: t.space[2],
    borderRadius: t.radius.sm,
    backgroundColor: t.colors.tint,
  },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[2] },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 144,
    paddingTop: t.space[2],
    paddingBottom: t.space[2],
    ...t.type.body,
    color: t.colors.text,
    outlineStyle: 'none',
  } as any,
  send: {
    width: 40,
    height: 40,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendOff: { backgroundColor: t.colors['surface-sunken'] },
  stop: { backgroundColor: t.colors['surface-sunken'], borderWidth: 1, borderColor: t.colors['border-strong'] },
  footRow: { alignItems: 'center', paddingTop: t.space[2] },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    padding: t.space[3],
    minHeight: 64,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
  },
  optionOn: { borderColor: t.colors.primary, backgroundColor: t.colors.tint },
  courseChips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
