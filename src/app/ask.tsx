import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, StyleSheet, StatusBar, Platform, ActivityIndicator, type ScrollViewInstance } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ZuriFonts } from '@/constants/zuri-theme';
import { UI } from '@/constants/zuri-ui';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { Chip, Segmented } from '@/components/ui/chip';
import { usePlanner } from '@/context/planner-context';
import { useResearch } from '@/context/research-context';
import { answerLocally, buildAssistantContext, summaryAnswer, type AssistantData } from '@/utils/assistant';
import { framedQuestion, freshIfRepeated, isAboutSchedule, looksLikeRefusal, researchSources, type ChatMode } from '@/utils/unified-chat';
import { SourceCard } from '@/components/source-card';
import { queryTerms, searchSources, type SourceHit } from '@/utils/source-search';
import { askZuriStream, searchMaterial, type ConversationSave } from '@/services/ai-api';
import { chatWithCoursePartner } from '@/services/academic-api';
import { PartnerWidget } from '@/components/partner-widget';
import { MarkdownText } from '@/components/markdown-text';
import { ReportAnswer } from '@/components/report-answer';
import { AIQuotaNote } from '@/components/ai-quota-note';
import { lightColors, radius, space } from '@/theme';
import { useConversations } from '@/context/conversations-context';

type Msg = import('@/context/conversations-context').ChatMessage;

const SCHEDULE_SUGGESTIONS = ['What classes do I have today?', 'What’s due this week?', 'Summarise my day'];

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
  const convs = useConversations();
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

  const scopeLabel = material
    ? `“${material.analysis?.title ?? material.name}”`
    : project
      ? `your research project “${project.title}”`
      : courseId
      ? state.courses.find((c) => c.id === courseId)?.code ?? 'this course'
      : everything
        ? 'anything: your notes, classes, deadlines and research'
        : 'your lectures and notes';

  const sourceCount = useMemo(() => {
    if (material) return 1;
    const l = lectures.filter((x) => x.analysis && (!courseId || x.courseId === courseId)).length;
    const m = materials.filter((x) => x.analysis && (!courseId || x.courseId === courseId)).length;
    return l + m;
  }, [lectures, materials, courseId, material]);

  const suggestions = useMemo(() => {
    const pool = material
      ? material.analysis?.concepts ?? []
      : [
          ...lectures.filter((l) => !courseId || l.courseId === courseId).flatMap((l) => l.analysis?.concepts ?? []),
          ...materials.filter((m) => !courseId || m.courseId === courseId).flatMap((m) => m.analysis?.concepts ?? []),
        ];
    const concepts = Array.from(new Set(pool.map((c) => c.title))).slice(0, 4).map((t) => `What is ${t.toLowerCase()}?`);
    if (project) {
      return [project.question, ...project.keywords.map((k) => `What do the sources say about ${k}?`)].filter(Boolean).slice(0, 3) as string[];
    }
    return everything ? [...SCHEDULE_SUGGESTIONS, ...concepts.slice(0, 2)] : concepts;
  }, [lectures, materials, courseId, material, project, everything]);

  const [thinking, setThinking] = useState(false);
  /** The course study partner's session, so it remembers this conversation. */
  const partnerSession = useRef<string | undefined>(undefined);
  /** The answer so far while it streams in. */
  const [liveText, setLiveText] = useState('');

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

  const ask = async (text?: string) => {
    const q = (text ?? input).trim();
    if (!q || thinking) return;
    const userMsg: Msg = { role: 'user', text: q };
    const history = msgs.map((m) => ({ role: m.role, content: m.text }));
    setMsgs((m) => [...m, userMsg]);
    setInput('');
    setThinking(true);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);

    const { hits, chunks } = await gatherSources(q);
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

    if (!reply) try {
      const earlier = msgs.filter((m) => m.role === 'user').map((m) => m.text);
      const question = freshIfRepeated(framedQuestion(q, { mode, project, hasSources: hits.length > 0 }), earlier);
      const onText = (soFar: string) => {
        setLiveText(soFar);
        scrollRef.current?.scrollToEnd({ animated: false });
      };
      let answer = await askZuriStream(question, chunks, history, onText, convId, save);
      let general = !project && mode === 'notes' && !chunks.length;
      // The server refused because the passages don't cover it: ask again without them.
      if (!project && chunks.length && looksLikeRefusal(answer)) {
        setLiveText('');
        // Without the earlier turns too: an earlier answer built on the passages can
        // make the AI refuse again.
        // Not saved by the server: the turn above already holds the question; the answer is appended later.
        answer = await askZuriStream(question, [], [], onText, undefined);
        general = true;
        retried = true;
      }
      reply = general
        ? { role: 'zuri', text: `${hits.length || mode === 'notes' ? notesLabel : ''}${answer}` }
        : { role: 'zuri', text: answer, sources: hits.length ? hits : undefined };
    } catch (e) {
      const why = e instanceof Error ? e.message : 'Zuri’s AI isn’t available right now.';
      reply = hits.length
        ? { role: 'zuri', text: `${why}\n\nHere’s what your ${hits.length === 1 ? 'source says' : 'sources say'} meanwhile:`, sources: hits }
        : { role: 'zuri', text: why };
    }

    const final: Msg = reply ?? { role: 'zuri', text: 'Zuri’s AI isn’t available right now. Please try again.' };
    // Messages the AI chat already saved on the server aren't sent again; the rest are (answers made on the
    // phone, the course partner's, errors, and the answer after a refusal).
    const turn: Msg[] = [
      serverSaved ? { ...userMsg, synced: true } : userMsg,
      serverSaved && !retried ? { ...final, synced: true } : final,
    ];
    setMsgs((m) => [...m, final]);
    setThinking(false);
    setLiveText('');
    // Every chat is kept in history; star it to save it.
    if (convId) convs.append(convId, turn);
    else setConvId(convs.start(scope, turn, id));
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);
  };

  // A question passed in (e.g. from an assignment) is asked straight away.
  useEffect(() => {
    if (params.q && !existing) ask(params.q);
  }, []);

  const newChat = () => {
    setMsgs([]);
    setConvId(undefined);
    partnerSession.current = undefined;
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as Href))}
          hitSlop={10}
          accessibilityLabel="Close"
        >
          <Ionicons name="close" size={24} color={UI.ink} />
        </Pressable>
        <Text style={styles.topTitle}>Ask Zuri</Text>
        <View style={{ flexDirection: 'row', gap: 18 }}>
          {convId && (
            <Pressable onPress={() => convs.toggleSaved(convId)} hitSlop={10} accessibilityLabel={saved ? 'Unsave conversation' : 'Save conversation'}>
              <Ionicons name={saved ? 'star' : 'star-outline'} size={21} color={saved ? UI.amber : UI.ink} />
            </Pressable>
          )}
          {msgs.length > 0 && (
            <Pressable onPress={newChat} hitSlop={10} accessibilityLabel="New conversation">
              <Ionicons name="create-outline" size={21} color={UI.ink} />
            </Pressable>
          )}
          <Pressable onPress={() => router.push('/ask-history' as Href)} hitSlop={10} accessibilityLabel="Conversation history">
            <Ionicons name="time-outline" size={22} color={UI.ink} />
          </Pressable>
        </View>
      </View>

      {!material && !project && (
        <View style={styles.modeRow}>
          <Segmented<ChatMode>
            options={[
              { key: 'notes', label: 'My notes' },
              { key: 'everything', label: 'Everything' },
            ]}
            value={mode}
            onChange={setMode}
          />
        </View>
      )}

      {project ? (
        <View style={[styles.scope, { flexDirection: 'row' }]}>
          <Chip label={`Project: ${project.title.slice(0, 28)}`} icon="close" on onPress={() => setProjectId(null)} />
        </View>
      ) : !material ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.scope} style={{ flexGrow: 0 }}>
          <Chip label="All courses" on={!courseId} onPress={() => setCourseId(null)} />
          {state.courses.map((c) => (
            <Chip key={c.id} label={c.code} on={courseId === c.id} onPress={() => setCourseId(c.id)} />
          ))}
        </ScrollView>
      ) : null}

      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView ref={scrollRef} contentContainerStyle={styles.thread} keyboardShouldPersistTaps="handled">
          {msgs.length === 0 && (
            <View style={styles.intro}>
              <View style={styles.introIcon}>
                <Ionicons name="chatbubble-ellipses-outline" size={26} color={UI.amber} />
              </View>
              <Text style={styles.introTitle}>Ask about {scopeLabel}</Text>
              <Text style={styles.introText}>
                {project
                  ? 'Zuri answers only from this project’s papers, evidence and notes, and cites each one.'
                  : everything
                    ? 'Zuri uses your lectures and notes, your classes, tests and deadlines, your research projects, and general knowledge, and shows the sources it used.'
                    : `Zuri answers only from your own ${material ? 'document' : 'lectures and notes'}, and shows the passages it used.`}{' '}
                {!material && !project && `${sourceCount} ${sourceCount === 1 ? 'note' : 'notes'} available.`}
              </Text>
            </View>
          )}
          {msgs.length === 0 && everything && (
            <View style={[styles.bubble, styles.zuri]}>
              <MarkdownText text={`Here’s your day:\n\n${summaryAnswer(scheduleData)}`} style={styles.bubbleText} />
            </View>
          )}

          {msgs.map((m, i) => (
            <View key={i} style={[styles.bubble, m.role === 'user' ? styles.user : styles.zuri]}>
              {m.role === 'zuri' ? (
                <MarkdownText text={m.text} style={styles.bubbleText} />
              ) : (
                <Text style={[styles.bubbleText, { color: lightColors['on-primary'] }]}>{m.text}</Text>
              )}
              {m.widget && <PartnerWidget widget={m.widget} />}
              {m.citations && (
                <Text style={[styles.footnote, { textAlign: 'left', paddingVertical: 4 }]}>From your course: {m.citations.slice(0, 3).join(' · ')}</Text>
              )}
              {m.sources && (
                <View style={{ gap: 8, marginTop: 10 }}>
                  {m.sources.map((s, idx) => (
                    <SourceCard key={`${s.id}-${s.location}`} hit={s} index={idx} />
                  ))}
                </View>
              )}
              {m.role === 'zuri' && <ReportAnswer text={m.text} surface="chat" />}
            </View>
          ))}
          {thinking &&
            (liveText ? (
              <View style={[styles.bubble, styles.zuri]} accessibilityLiveRegion="polite">
                <MarkdownText text={liveText} style={styles.bubbleText} />
              </View>
            ) : (
              <View style={[styles.bubble, styles.zuri, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                <ActivityIndicator size="small" color={UI.ink} />
                <Text style={styles.bubbleText}>Zuri is thinking…</Text>
              </View>
            ))}
        </ScrollView>

        {suggestions.length > 0 && msgs.length === 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.suggest} style={{ flexGrow: 0 }}>
            {suggestions.map((s) => (
              <Pressable key={s} style={styles.suggestChip} onPress={() => ask(s)}>
                <Text style={styles.suggestText}>{s}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            placeholder="Ask a question…"
            placeholderTextColor={UI.muted}
            value={input}
            onChangeText={setInput}
            onSubmitEditing={() => ask()}
            returnKeyType="send"
          />
          <Pressable style={styles.send} onPress={() => ask()} accessibilityLabel="Send">
            <Ionicons name="arrow-up" size={20} color="#fff" />
          </Pressable>
        </View>
        <Text style={styles.footnote}>
          {mode === 'notes' && !project
            ? 'My notes: answers come from your lectures and documents first. When they don’t cover it, Zuri says so and gives a general answer.'
            : 'Zuri can make mistakes. Check important facts against your sources.'}
        </Text>
        <AIQuotaNote />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: UI.bg },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    borderBottomWidth: 1,
    borderBottomColor: UI.borderSoft,
  },
  topTitle: { fontFamily: ZuriFonts.labelSmBold, fontSize: 15, color: UI.ink },
  scope: { gap: 8, paddingHorizontal: 20, paddingVertical: 10 },
  modeRow: { paddingHorizontal: 20, paddingTop: 10 },
  thread: { padding: 20, gap: 12, maxWidth: 680, width: '100%', alignSelf: 'center', flexGrow: 1 },
  intro: { alignItems: 'center', paddingVertical: 32, paddingHorizontal: 12 },
  introIcon: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: UI.amberSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  introTitle: { fontFamily: ZuriFonts.headlineMd, fontSize: 21, color: UI.ink, textAlign: 'center', marginBottom: 6 },
  introText: { fontFamily: ZuriFonts.bodyRegular, fontSize: 14, lineHeight: 21, color: UI.inkSoft, textAlign: 'center' },
  bubble: { maxWidth: '92%', borderRadius: 16, padding: 12 },
  user: { alignSelf: 'flex-end', backgroundColor: UI.ink },
  zuri: { alignSelf: 'flex-start', backgroundColor: UI.cardMuted },
  bubbleText: { fontFamily: ZuriFonts.bodyRegular, fontSize: 14, lineHeight: 20, color: UI.ink },
  suggest: { gap: 8, paddingHorizontal: 20, paddingVertical: 8 },
  suggestChip: {
    borderWidth: 1,
    borderColor: UI.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: UI.card,
  },
  suggestText: { fontFamily: ZuriFonts.bodyMedium, fontSize: 13, color: UI.ink },
  inputRow: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 20, paddingTop: 4 },
  input: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: UI.border,
    backgroundColor: UI.card,
    paddingHorizontal: 16,
    fontFamily: ZuriFonts.bodyRegular,
    fontSize: 15,
    color: UI.ink,
  },
  send: { width: 48, height: 48, borderRadius: 24, backgroundColor: UI.ink, alignItems: 'center', justifyContent: 'center' },
  footnote: { fontFamily: ZuriFonts.bodyRegular, fontSize: 11, color: UI.muted, textAlign: 'center', paddingVertical: 8 },
});
