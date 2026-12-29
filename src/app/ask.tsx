import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  View,
  Pressable,
  ScrollView,
  TextInput,
  Platform,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewInstance,
  type TextInputInstance,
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
import { answerLocally, buildAssistantContext, type AssistantData } from '@/utils/assistant';
import { framedQuestion, freshIfRepeated, isAboutSchedule, looksLikeRefusal, researchSources, type ChatMode } from '@/utils/unified-chat';
import { queryTerms, searchSources, type SourceHit } from '@/utils/source-search';
import { askZuriStream, searchMaterial, type ConversationSave } from '@/services/ai-api';
import { chatWithCoursePartner } from '@/services/academic-api';
import { MarkdownText } from '@/components/markdown-text';
import { AIQuotaNote } from '@/components/ai-quota-note';
import { AnswerBlock, QuestionBubble, type FollowUp } from '@/components/chat/answer';
import { TypingDots } from '@/components/chat/typing-dots';
import { ChatPanel } from '@/components/chat/chat-panel';
import { leaveLayer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useDictation } from '@/hooks/use-dictation';
import { liveTranscriptionAvailable } from '@/hooks/use-live-transcript';
import { answeredBefore } from '@/utils/chat-history';
import { onReset } from '@/utils/reset';
import { Choices } from '@/components/ui/choices';
import { BottomSheet, Text, haptics, makeStyles, useTheme } from '@/theme';
import { useConversations, type Conversation } from '@/context/conversations-context';
import { useNetwork } from '@/context/network-context';
import { useFlag } from '@/services/feature-flags';
import { voiceAvailable } from '@/services/voice/native';

type Msg = import('@/context/conversations-context').ChatMessage;

/** One-tap follow-ups under the latest answer (study moves, not generic chat). */
const FOLLOW_UPS: FollowUp[] = [
  { label: 'Explain it more simply', icon: 'book-outline' },
  { label: 'Give me an example', icon: 'flash-outline' },
  { label: 'Quiz me on this', icon: 'checkmark-circle-outline' },
];
/** Typed but not sent, per chat: still there when the student comes back. */
const drafts = new Map<string, string>();
onReset(() => drafts.clear());
const LONGEST = 4000;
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
 * Narrow it to one course (?courseId), one lecture (?lectureId), one document (?materialId) or one
 * research project (?projectId). The passages used are shown under each answer.
 *
 * Opens on a new chat. Old chats and "New chat" are in a panel that slides in from the left
 * (?history=1 opens with it out), so changing chats never leaves this screen. The microphone
 * writes into the message box; Talk to Zuri, the hands-free conversation, is its own screen
 * and comes back to this same chat.
 *
 * Layout follows today's AI chat apps: answers full width, a composer that grows,
 * Stop while it writes, follow-up chips, and the thread only follows new text while
 * you're at the bottom (a button brings you back).
 */
export default function AskScreen() {
  const params = useLocalSearchParams<{
    courseId?: string;
    materialId?: string;
    lectureId?: string;
    projectId?: string;
    mode?: ChatMode;
    q?: string;
    conversationId?: string;
    history?: string;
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

  const [materialId, setMaterialId] = useState(existing?.scope.materialId ?? (params.materialId || undefined));
  const material = materialId ? getMaterial(materialId) : undefined;
  /** One lecture: until the student changes what Zuri uses. */
  const [lectureId, setLectureId] = useState(existing ? existing.scope.lectureId : params.lectureId || undefined);
  const lecture = lectureId ? lectures.find((l) => l.id === lectureId && l.analysis) : undefined;
  const [courseId, setCourseId] = useState<string | null>(existing?.scope.courseId ?? (params.courseId || null));
  const [projectId, setProjectId] = useState<string | null>(existing?.scope.projectId ?? (params.projectId || null));
  const project = projectId ? research.projects.find((p) => p.id === projectId) : undefined;
  const [mode, setMode] = useState<ChatMode>(existing?.scope.mode ?? params.mode ?? (materialId || params.lectureId ? 'notes' : 'everything'));
  const everything = mode === 'everything' && !material && !project;
  const [msgs, setMsgs] = useState<Msg[]>(existing?.messages ?? []);
  const [convId, setConvId] = useState<string | undefined>(existing?.id);
  const draftKey = convId ?? [materialId, lectureId, projectId, courseId].find(Boolean) ?? 'new';
  const [input, setInputState] = useState(() => drafts.get(draftKey) ?? '');
  const setInput = (text: string) => {
    const t = text.slice(0, LONGEST);
    setInputState(t);
    if (t) drafts.set(draftKey, t);
    else drafts.delete(draftKey);
  };
  const inputRef = useRef<TextInputInstance>(null);
  const [canDictate] = useState(liveTranscriptionAvailable);
  const dictation = useDictation(setInput);
  const [panelOpen, setPanelOpen] = useState(params.history === '1');
  /** The chat Talk to Zuri is adding to. */
  const [talkId, setTalkId] = useState<string>();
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

  /** Shows a saved chat here, with what it was about. An answer still being written lands in its own chat. */
  const openChat = (c: Conversation) => {
    dictation.stop();
    runRef.current++;
    setMsgs(c.messages);
    setConvId(c.id);
    setTalkId(undefined);
    setCourseId(c.scope.courseId ?? null);
    setProjectId(c.scope.projectId ?? null);
    setMaterialId(c.scope.materialId);
    setLectureId(c.scope.lectureId);
    setMode(c.scope.mode ?? 'everything');
    setInputState(drafts.get(c.id) ?? '');
    setPhase('idle');
    setLiveText('');
    partnerSession.current = undefined;
    pinned.current = true;
    setAtBottom(true);
    setPanelOpen(false);
    scrollToEnd(false);
  };

  // Asked for by link: now, or once the saved chats have loaded (cold start, notification).
  useEffect(() => {
    if (existing && existing.id !== convId) openChat(existing);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.conversationId, !!existing]);

  // The chat grew somewhere else: Talk to Zuri, another phone, or an answer that finished after they looked away.
  const stored = convs.get(convId ?? talkId ?? '');
  useEffect(() => {
    if (!stored || thinking || stored.messages.length <= msgs.length) return;
    setMsgs(stored.messages);
    setConvId(stored.id);
    scrollToEnd(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored?.messages.length, thinking]);

  const courseCode = courseId ? state.courses.find((c) => c.id === courseId)?.code ?? 'This course' : null;
  const scopeShort = material
    ? material.analysis?.title ?? material.name
    : project
      ? project.title
      : lecture
        ? lecture.analysis!.title
        : `${mode === 'notes' ? 'only my notes' : 'everything'}${courseCode ? ` in ${courseCode}` : ''}`;

  /** Context for the AI: the best local passages, plus the user's own processed server materials. */
  const gatherSources = async (q: string): Promise<{ hits: SourceHit[]; chunks: string[] }> => {
    const style = state.preferences.aiAnswerStyle === 'concise' ? 2 : 4;
    if (project) {
      // One research project: its papers, saved evidence and notes.
      const top = researchSources(q, research.projects, research.projectPapers, { projectId: project.id, limit: 5 });
      return { hits: top, chunks: top.map((h) => `${h.location}: ${h.text}`) };
    }
    if (lecture) {
      const said = searchSources(q, { lectures: [lecture], materials: [] }, {}, 5);
      return { hits: said, chunks: said.map((h) => `${h.title}, ${h.location}:\n${h.text}`) };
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
  const ask = async (text?: string, base: Msg[] = msgs, again = false) => {
    const q = (text ?? input).trim();
    if (!q || thinking) return;
    dictation.stop();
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
    const scope = { courseId: courseId ?? undefined, materialId: material?.id, projectId: project?.id, ...(lecture ? { lectureId: lecture.id } : {}), mode };
    let serverSaved = false;
    let retried = false;
    const { lectureId: _phoneOnly, ...serverScope } = scope as Conversation['scope'];
    const save: ConversationSave = {
      conversation: { client_id: id, user_text: q, scope: serverScope, ...(hits.length ? { sources: hits } : {}) },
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
    const notesLabel = `Your ${material ? 'document doesn’t' : lecture ? 'notes from this lecture don’t' : courseId ? 'notes for this course don’t' : 'notes don’t'} cover this, so here’s a general answer:\n\n`;

    // A catalogue course has a study partner on the server that knows its syllabus,
    // your weak topics and past chats, and can reply with flashcards, a quiz or a concept card.
    const partnerCourse = !reply && !material && !project && !lecture && courseId ? state.courses.find((c) => c.id === courseId && c.catalogue && c.serverId) : undefined;
    if (partnerCourse) {
      try {
        const stopped = new Promise<never>((_, reject) => controller.signal.addEventListener('abort', () => reject(new Error('stopped'))));
        const asking = chatWithCoursePartner(partnerCourse.serverId!, {
          message: q,
          session_id: partnerSession.current,
          history: history.slice(-6).map((h) => ({ role: h.role === 'zuri' ? 'assistant' : 'user', content: h.content })),
        });
        const res = await Promise.race([asking, stopped]);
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
        const earlier = base.filter((m) => m.role === 'user' && !m.failed).map((m) => m.text);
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
    const asked: Msg = serverSaved ? { ...userMsg, synced: true } : final.failed ? { ...userMsg, failed: true } : userMsg;
    const turn: Msg[] = [
      asked,
      serverSaved && !retried ? { ...final, synced: true } : final,
    ];
    // Every chat is kept in history (even if they left or started a new chat meanwhile); star it to save it.
    if (convId) convs.append(convId, turn, again);
    else {
      const newId = convs.start(scope, turn, id);
      if (live()) setConvId(newId);
    }
    if (abortRef.current === controller) abortRef.current = null;
    if (!live()) return;
    setMsgs([...base, asked, final]);
    AccessibilityInfo.announceForAccessibility(final.failed ? 'That didn’t work' : 'Zuri has answered');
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
    // An older failed turn is already on the server: it stays, and the question is asked under it.
    if (msgs[q].failed) ask(msgs[q].text, msgs.slice(0, q), true);
    else ask(msgs[q].text);
  };

  // A question passed in (e.g. from an assignment) is asked straight away.
  useEffect(() => {
    if (!params.q || existing) return;
    // Tapped before ("Explain Quicksort simply"): show that answer again instead of a second copy of the chat.
    const before = answeredBefore(convs.conversations, params.q, { courseId: courseId ?? undefined, materialId, projectId: projectId ?? undefined });
    if (before) openChat(before);
    else ask(params.q);
  }, []);

  const newChat = () => {
    abortRef.current?.abort();
    runRef.current++;
    dictation.stop();
    setMsgs([]);
    setConvId(undefined);
    setTalkId(undefined);
    setInputState('');
    setPhase('idle');
    setLiveText('');
    partnerSession.current = undefined;
    pinned.current = true;
    setAtBottom(true);
  };

  /** "New chat" in the panel or at the top: nothing carried over, not even the course. */
  const startOver = () => {
    newChat();
    setCourseId(null);
    setProjectId(null);
    setMaterialId(undefined);
    setLectureId(undefined);
    setMode('everything');
    setPanelOpen(false);
  };

  const talk = () => {
    dictation.stop();
    const id = convId ?? convs.newId();
    setTalkId(id);
    router.push({ pathname: '/voice', params: { conversationId: id } } as unknown as Href);
  };

  /** What to try first, from what they have. */
  const starters = useMemo(() => {
    if (materialId || lectureId || projectId) return [];
    const latest = lectures.find((l) => l.analysis && (!courseId || l.courseId === courseId));
    return [
      ...(latest ? [`Quiz me on ${latest.analysis!.title}`] : []),
      ...(!courseId && mode === 'everything' && state.timetable.length ? ['What do I have tomorrow?'] : []),
    ];
  }, [materialId, lectureId, projectId, courseId, mode, lectures, state.timetable.length]);

  /** Changing what Zuri uses mid-chat starts a new chat, so answers never mix scopes. */
  const changeScope = (next: { courseId?: string | null; mode?: ChatMode; whole?: boolean }) => {
    if (msgs.length) newChat();
    setLectureId(undefined);
    if (next.courseId !== undefined) setCourseId(next.courseId);
    if (next.mode) setMode(next.mode);
    if (next.whole) {
      setProjectId(null);
      setMaterialId(undefined);
    }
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

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <View style={styles.header}>
        <HeaderButton icon="menu" label="Chat history" onPress={() => setPanelOpen(true)} />
        <Text variant="callout" color="text-muted" numberOfLines={1} style={styles.title}>
          {convId ? (convs.get(convId)?.title ?? '') : 'New chat'}
        </Text>
        {msgs.length > 0 && <HeaderButton icon="create-outline" label="New chat" onPress={startOver} />}
        <HeaderButton icon="close" label="Close" onPress={() => leaveLayer('/(tabs)')} />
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
                <Statement>{project ? 'Ask your papers' : material ? 'Ask about this file' : lecture ? 'What wasn’t clear?' : 'What are you stuck on?'}</Statement>
                <Rows>
                  {starters.map((q) => (
                    <Row key={q} icon="chatbubble-outline" title={q} onPress={() => ask(q)} />
                  ))}
                  {voiceOn && <Row icon="headset-outline" title="Talk to Zuri" hint="Hands-free, out loud" onPress={talk} />}
                </Rows>
              </View>
            )}

            {msgs.map((m, i) =>
              m.role === 'user' ? (
                <QuestionBubble
                  key={`m${i}`}
                  text={m.text}
                  onEdit={() => {
                    dictation.stop();
                    setInput(m.text);
                    inputRef.current?.focus();
                  }}
                />
              ) : (
                <AnswerBlock
                  key={`m${i}`}
                  msg={m}
                  onRetry={m.failed && i === lastIndex && !thinking ? () => retry(i) : undefined}
                  followUps={i === lastIndex && !m.failed && !thinking ? { items: FOLLOW_UPS, onAsk: ask } : undefined}
                />
              )
            )}

            {thinking &&
              (liveText ? (
                <View>
                  <AnswerBlock msg={{ text: liveText }} streaming />
                </View>
              ) : (
                <TypingDots label={phase === 'searching' && !project ? 'Looking through your notes' : 'Writing an answer'} />
              ))}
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
            <View style={styles.inputRow}>
              <TextInput
                ref={inputRef}
                style={styles.input}
                placeholder={dictation.listening ? 'Say your question' : msgs.length ? 'Ask a follow-up' : 'Ask anything'}
                placeholderTextColor={colors['text-subtle']}
                value={input}
                onChangeText={(t) => {
                  // Fixing a word by hand: the microphone lets go, so it can't write over it.
                  if (dictation.listening) dictation.stop();
                  setInput(t);
                }}
                onKeyPress={onKeyPress}
                multiline
                rows={1}
                maxLength={LONGEST}
                accessibilityLabel="Your question"
              />
              {canDictate && !thinking && (
                <Pressable
                  onPress={() => {
                    haptics.light();
                    if (dictation.listening) dictation.stop();
                    else dictation.start(input);
                  }}
                  style={[styles.send, dictation.listening ? styles.hearing : styles.mic]}
                  accessibilityRole="button"
                  accessibilityLabel={dictation.listening ? 'Stop dictating' : 'Speak instead of typing'}
                  hitSlop={4}
                >
                  <Ionicons name={dictation.listening ? 'stop' : 'mic-outline'} size={size['icon-md']} color={dictation.listening ? colors['on-accent'] : colors.text} />
                </Pressable>
              )}
              {thinking ? (
                <Pressable onPress={stop} style={[styles.send, styles.stop]} accessibilityRole="button" accessibilityLabel="Stop the answer" hitSlop={4}>
                  <Ionicons name="stop" size={size['icon-sm']} color={colors.text} />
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
          <View style={styles.under}>
            {dictation.listening || dictation.problem ? (
              <Text variant="footnote" color={dictation.problem ? 'danger' : 'text-muted'} style={styles.center} accessibilityLiveRegion="polite">
                {dictation.problem || 'Listening. Your phone may use Google or Apple to write it down.'}
              </Text>
            ) : project || material ? (
              <TextLink center label={`Using: ${project ? 'this project' : 'this file'}. Use everything`} onPress={() => changeScope({ mode: 'everything', whole: true })} />
            ) : (
              <TextLink center label={`Using: ${scopeShort}`} onPress={() => setScopeOpen(true)} />
            )}
          </View>
          <AIQuotaNote />
        </View>
      </KeyboardAvoidingView>

      <ChatPanel visible={panelOpen} currentId={convId} onClose={() => setPanelOpen(false)} onNew={startOver} onOpen={openChat} onRemoved={startOver} />

      <BottomSheet visible={scopeOpen} onDismiss={() => setScopeOpen(false)} title="What should Zuri use?" primary={{ label: 'Done', onPress: () => setScopeOpen(false) }}>
        <Rows>
          {lecture && <Row icon="checkmark" title={lecture.analysis!.title} hint="Only this lecture" />}
          <Row
            icon={!lecture && mode === 'everything' ? 'checkmark' : 'globe-outline'}
            title="Everything"
            hint="Notes, classes, deadlines and general knowledge"
            onPress={() => changeScope({ mode: 'everything' })}
          />
          <Row icon={!lecture && mode === 'notes' ? 'checkmark' : 'book-outline'} title="Only my notes" hint="General knowledge only when they don’t cover it" onPress={() => changeScope({ mode: 'notes' })} />
        </Rows>
        {state.courses.length > 0 && (
          <Choices
            label="Course"
            options={[{ key: '', label: 'All' }, ...state.courses.map((c) => ({ key: c.id, label: c.code }))]}
            value={courseId ?? ''}
            onChange={(id) => changeScope({ courseId: id || null })}
          />
        )}
        {msgs.length > 0 && (
          <Text variant="footnote" color="text-muted">
            Changing this starts a new chat. This one stays in your history.
          </Text>
        )}
      </BottomSheet>
    </SafeAreaView>
  );
}

function HeaderButton({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <Pressable onPress={onPress} style={styles.headerBtn} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={size['icon-lg']} color={colors.text} />
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.space[2] },
  headerBtn: { width: t.size['touch-target'], height: t.size['touch-target'], alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1 },
  mic: { backgroundColor: 'transparent' },
  hearing: { backgroundColor: t.colors.accent },
  container: { flex: 1, backgroundColor: t.colors.surface },
  thread: {
    paddingHorizontal: t.space[5],
    paddingTop: t.space[5],
    paddingBottom: t.space[6],
    gap: t.space[5],
    maxWidth: 720,
    width: '100%',
    alignSelf: 'center',
    flexGrow: 1,
  },
  empty: { flexGrow: 1, justifyContent: 'center', gap: t.space[3], paddingVertical: t.space[6] },
  center: { textAlign: 'center' },
  jump: {
    position: 'absolute',
    alignSelf: 'center',
    bottom: t.space[3],
    width: 40,
    height: 40,
    borderRadius: t.radius.full,
    backgroundColor: t.colors['surface-raised'],
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: t.shadows.raised
  },
  composerWrap: { paddingHorizontal: t.space[3], paddingTop: t.space[2], maxWidth: 720, width: '100%', alignSelf: 'center' },
  composer: {
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[2],
    borderWidth: 1,
    borderColor: t.colors['border-strong'],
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
  under: { alignItems: 'center', minHeight: t.size['touch-target'], justifyContent: 'center' },
}));
