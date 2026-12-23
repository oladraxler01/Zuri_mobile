import React, { useState } from 'react';
import { View, Text, Pressable, ScrollView, Modal, TextInput } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import type { Lecture, LectureConcept, TranscriptSegment } from '@/types/lecture';
import { formatClock } from '@/utils/time';
import { searchTranscript } from '@/utils/transcript-search';
import { ReportAnswer } from '@/components/report-answer';
import { useTabStyles } from './tab-styles';
import { formatDueDate } from '@/utils/daily-recap';
import { lectureRef } from './lecture-card';
import { useSchoolWords } from '@/context/school-words-context';
import { makeStyles, useTheme } from '@/theme';

interface Props {
  lecture: Lecture;
  canSeek: boolean;
  onSeek: (seconds: number) => void;
  onOpenQuiz: () => void;
  /** flashcard self-rating: knew it or not */
  onCard?: (card: { question: string; answer: string }, knew: boolean) => void;
}

type ChatMsg = { role: 'user' | 'zuri'; text: string; refs?: TranscriptSegment[] };

/** Summary, "what you need to know", knowledge gap and study actions. */
export function OverviewTab({ lecture, canSeek, onSeek, onOpenQuiz, onCard }: Props) {
  const words = useSchoolWords();
  const t = useTabStyles();
  const styles = useStyles();
  const { colors } = useTheme();
  const a = lecture.analysis!;
  const refId = lectureRef(lecture);
  // Everything AI-written below the summary, as one report.
  const keyPoints = [
    ...(a.todos ?? []).map((td) => td.text),
    ...a.concepts.map((c) => `${c.title}: ${c.summary}`),
    a.knowledgeGap ? `${a.knowledgeGap.concept}: ${a.knowledgeGap.reason}\n${a.knowledgeGap.explanation ?? ''}` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const [concept, setConcept] = useState<LectureConcept | null>(null);
  const [gapOpen, setGapOpen] = useState(false);
  const [cardsOpen, setCardsOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);

  return (
    <>
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={t.scroll} showsVerticalScrollIndicator={false}>
        {a.source === 'sample' && (
          <View style={t.banner}>
            <Ionicons name="information-circle-outline" size={18} color={colors['accent-text']} />
            <Text style={t.bannerText}>
              Sample results. The transcription server isn't connected yet, so this shows example content instead of
              your recording's.
            </Text>
          </View>
        )}

        {lecture.classSessionId && (
          <View style={styles.onlineBadge}>
            <Ionicons name="videocam-outline" size={14} color={colors.text} />
            <Text style={styles.onlineBadgeText}>Online class · notes taken by Zuri</Text>
          </View>
        )}

        <Text style={t.sectionHeading}>Summary</Text>
        <Text style={t.body}>{a.summary}</Text>
        <ReportAnswer text={a.summary} surface="summary" refId={refId} />

        {a.todos && a.todos.length > 0 && (
          <>
            <Text style={[t.sectionHeading, { marginTop: 28 }]}>To-dos from this class</Text>
            <View style={styles.todoBox}>
              {a.todos.map((td, i) => (
                <View key={`${td.text}-${i}`} style={styles.todoRow}>
                  <Ionicons name="checkbox-outline" size={18} color={colors['accent-text']} />
                  <View style={{ flex: 1 }}>
                    <Text style={t.body}>{td.text}</Text>
                    {td.dueDate ? <Text style={styles.todoDue}>Due {formatDueDate(td.dueDate)}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          </>
        )}

        <Text style={[t.sectionHeading, { marginTop: 28 }]}>What you need to know</Text>
        <View style={styles.grid}>
          {a.concepts.map((c, i) => (
            <Pressable
              key={c.id}
              style={({ pressed }) => [
                styles.concept,
                i === a.concepts.length - 1 && a.concepts.length % 2 === 1 && styles.conceptFull,
                pressed && t.pressed,
              ]}
              onPress={() => setConcept(c)}
              accessibilityRole="button"
            >
              <View style={styles.conceptTop}>
                <Text style={styles.conceptTitle}>
                  {i + 1}. {c.title}
                </Text>
                <Ionicons name={c.icon} size={18} color={colors['text-subtle']} />
              </View>
              <Text style={styles.conceptSummary}>{c.summary}</Text>
            </Pressable>
          ))}
        </View>

        {a.knowledgeGap && (
          <View style={styles.gap}>
            <View style={styles.gapIcon}>
              <Ionicons name="flag" size={14} color={colors['on-tint']} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.gapLabel}>WORTH REVISITING</Text>
              <Text style={styles.gapTitle}>{a.knowledgeGap.concept}</Text>
              <Text style={styles.gapReason}>{a.knowledgeGap.reason}</Text>
              <Pressable style={styles.gapLink} onPress={() => setGapOpen(true)}>
                <Text style={styles.gapLinkText}>Review concept</Text>
                <Ionicons name="arrow-forward" size={14} color={colors.text} />
              </Pressable>
            </View>
          </View>
        )}

        <ReportAnswer text={keyPoints} surface="notes" refId={refId} />

        <Text style={[t.sectionHeading, { marginTop: 28 }]}>Study this {words.lecture}</Text>
        <View style={{ gap: 10 }}>
          <Pressable style={({ pressed }) => [t.primaryBtn, pressed && t.pressed]} onPress={onOpenQuiz}>
            <Ionicons name="help-circle-outline" size={18} color={colors['on-primary']} />
            <Text style={t.primaryBtnText}>Take the quiz · {a.questions.length} questions</Text>
          </Pressable>
          <Pressable style={({ pressed }) => [t.secondaryBtn, pressed && t.pressed]} onPress={() => setCardsOpen(true)}>
            <Ionicons name="albums-outline" size={18} color={colors.text} />
            <Text style={t.secondaryBtnText}>Flashcards · {a.flashcards.length}</Text>
          </Pressable>
          <Pressable
            style={({ pressed }) => [t.secondaryBtn, { borderColor: colors.accent }, pressed && t.pressed]}
            onPress={() => setAskOpen(true)}
          >
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors['accent-text']} />
            <Text style={[t.secondaryBtnText, { color: colors['on-tint'] }]}>Ask about this {words.lecture}</Text>
          </Pressable>
        </View>
      </KeyboardAwareScrollView>

      <ConceptSheet
        concept={concept}
        lecture={lecture}
        canSeek={canSeek}
        onSeek={(s) => {
          setConcept(null);
          onSeek(s);
        }}
        onClose={() => setConcept(null)}
      />

      {a.knowledgeGap && (
        <Modal statusBarTranslucent navigationBarTranslucent visible={gapOpen} transparent animationType="slide" onRequestClose={() => setGapOpen(false)}>
          <View style={t.backdrop}>
            <View style={t.sheet}>
              <View style={t.sheetHeader}>
                <Text style={t.sheetTitle}>{a.knowledgeGap.concept}</Text>
                <Pressable onPress={() => setGapOpen(false)} hitSlop={10} accessibilityLabel="Close">
                  <Ionicons name="close" size={24} color={colors.text} />
                </Pressable>
              </View>
              <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled">
                <Text style={t.body}>{a.knowledgeGap.explanation ?? a.knowledgeGap.reason}</Text>
              </KeyboardAwareScrollView>
              <Pressable
                style={({ pressed }) => [t.primaryBtn, { marginTop: 18 }, pressed && t.pressed]}
                onPress={() => setGapOpen(false)}
              >
                <Text style={t.primaryBtnText}>Got it</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      )}

      <FlashcardSheet visible={cardsOpen} lecture={lecture} onClose={() => setCardsOpen(false)} onCard={onCard} />
      <AskSheet
        visible={askOpen}
        lecture={lecture}
        canSeek={canSeek}
        onSeek={(s) => {
          setAskOpen(false);
          onSeek(s);
        }}
        onClose={() => setAskOpen(false)}
      />
    </>
  );
}

function TranscriptRef({
  seg,
  canSeek,
  onSeek,
}: {
  seg: TranscriptSegment;
  canSeek: boolean;
  onSeek: (s: number) => void;
}) {
  const t = useTabStyles();
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      disabled={!canSeek}
      onPress={() => onSeek(seg.start)}
      style={({ pressed }) => [styles.ref, pressed && t.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`Play from ${formatClock(seg.start)}`}
    >
      <View style={t.timeChip}>
        <Text style={t.timeChipText}>{formatClock(seg.start)}</Text>
      </View>
      <Text style={styles.refText}>"{seg.text}"</Text>
      {canSeek && <Ionicons name="play-circle-outline" size={18} color={colors['accent-text']} />}
    </Pressable>
  );
}

function ConceptSheet({
  concept,
  lecture,
  canSeek,
  onSeek,
  onClose,
}: {
  concept: LectureConcept | null;
  lecture: Lecture;
  canSeek: boolean;
  onSeek: (s: number) => void;
  onClose: () => void;
}) {
  const t = useTabStyles();
  const styles = useStyles();
  const { colors } = useTheme();
  const mentions = concept ? searchTranscript(lecture.analysis!.transcript, concept.title, 3) : [];
  return (
    <Modal statusBarTranslucent navigationBarTranslucent visible={!!concept} transparent animationType="slide" onRequestClose={onClose}>
      <View style={t.backdrop}>
        <View style={t.sheet}>
          <View style={t.sheetHeader}>
            <Text style={t.sheetTitle}>{concept?.title}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>
          <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled">
            <Text style={t.body}>{concept?.summary}</Text>
            {mentions.length > 0 && (
              <>
                <Text style={styles.subLabel}>WHERE IT CAME UP</Text>
                <View style={{ gap: 8 }}>
                  {mentions.map((m) => (
                    <TranscriptRef key={m.start} seg={m} canSeek={canSeek} onSeek={onSeek} />
                  ))}
                </View>
              </>
            )}
          </KeyboardAwareScrollView>
        </View>
      </View>
    </Modal>
  );
}

function FlashcardSheet({
  visible,
  lecture,
  onClose,
  onCard,
}: {
  visible: boolean;
  lecture: Lecture;
  onClose: () => void;
  onCard?: (card: { question: string; answer: string }, knew: boolean) => void;
}) {
  const t = useTabStyles();
  const styles = useStyles();
  const { colors } = useTheme();
  const cards = lecture.analysis!.flashcards;
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);

  const close = () => {
    setIdx(0);
    setFlipped(false);
    onClose();
  };

  if (!cards.length) return null;
  const card = cards[idx];
  const last = idx === cards.length - 1;

  return (
    <Modal statusBarTranslucent navigationBarTranslucent visible={visible} transparent animationType="slide" onRequestClose={close}>
      <View style={t.backdrop}>
        <View style={t.sheet}>
          <View style={t.sheetHeader}>
            <Text style={t.sheetTitle}>
              Flashcards · {idx + 1}/{cards.length}
            </Text>
            <Pressable onPress={close} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.dots}>
            {cards.map((_, i) => (
              <View key={i} style={[styles.dot, i <= idx && styles.dotOn]} />
            ))}
          </View>

          <Pressable
            style={[styles.flashcard, flipped && styles.flashcardFlipped]}
            onPress={() => setFlipped((f) => !f)}
            accessibilityRole="button"
            accessibilityHint="Tap to flip"
          >
            <Text style={[styles.flashTag, flipped && { color: colors['accent-text'] }]}>
              {flipped ? 'ANSWER' : 'QUESTION · TAP TO FLIP'}
            </Text>
            <Text style={[styles.flashText, flipped && { color: colors['on-primary'] }]}>
              {flipped ? card.answer : card.question}
            </Text>
          </Pressable>
          <ReportAnswer key={idx} text={`${card.question}\n${card.answer}`} surface="flashcards" refId={lectureRef(lecture)} />

          {flipped && onCard ? (
          <View style={styles.flashNav}>
            <Pressable
              style={({ pressed }) => [t.secondaryBtn, { flex: 1 }, pressed && t.pressed]}
              onPress={() => {
                onCard(card, false);
                if (last) return close();
                setFlipped(false);
                setIdx((i) => i + 1);
              }}
            >
              <Ionicons name="refresh" size={18} color={colors.text} />
              <Text style={t.secondaryBtnText}>Still learning</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [t.primaryBtn, { flex: 1 }, pressed && t.pressed]}
              onPress={() => {
                onCard(card, true);
                if (last) return close();
                setFlipped(false);
                setIdx((i) => i + 1);
              }}
            >
              <Ionicons name="checkmark" size={18} color={colors['on-primary']} />
              <Text style={t.primaryBtnText}>Got it</Text>
            </Pressable>
          </View>
          ) : (
          <View style={styles.flashNav}>
            <Pressable
              style={({ pressed }) => [t.secondaryBtn, { flex: 1 }, idx === 0 && { opacity: 0.4 }, pressed && t.pressed]}
              disabled={idx === 0}
              onPress={() => {
                setFlipped(false);
                setIdx((i) => i - 1);
              }}
            >
              <Ionicons name="arrow-back" size={18} color={colors.text} />
              <Text style={t.secondaryBtnText}>Back</Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [t.primaryBtn, { flex: 1 }, pressed && t.pressed]}
              onPress={() => {
                if (last) return close();
                setFlipped(false);
                setIdx((i) => i + 1);
              }}
            >
              <Text style={t.primaryBtnText}>{last ? 'Done' : 'Next'}</Text>
              {!last && <Ionicons name="arrow-forward" size={18} color={colors['on-primary']} />}
            </Pressable>
          </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

function AskSheet({
  visible,
  lecture,
  canSeek,
  onSeek,
  onClose,
}: {
  visible: boolean;
  lecture: Lecture;
  canSeek: boolean;
  onSeek: (s: number) => void;
  onClose: () => void;
}) {
  const words = useSchoolWords();
  const t = useTabStyles();
  const styles = useStyles();
  const { colors } = useTheme();
  const transcript = lecture.analysis!.transcript;
  const [input, setInput] = useState('');
  const [msgs, setMsgs] = useState<ChatMsg[]>([
    {
      role: 'zuri',
      text: `Ask me anything about this ${lecture.courseCode} ${words.lecture}. I'll point you to the exact moments in the recording.`,
    },
  ]);

  const send = (text?: string) => {
    const q = (text ?? input).trim();
    if (!q) return;
    const refs = searchTranscript(transcript, q, 2);
    const reply: ChatMsg = refs.length
      ? { role: 'zuri', text: 'Here is what was said about that:', refs }
      : {
          role: 'zuri',
          text: `I couldn't find that in this ${words.lecture}'s transcript. Try different words, or check the Transcript tab.`,
        };
    setMsgs((m) => [...m, { role: 'user', text: q }, reply]);
    setInput('');
  };

  const suggestions = lecture.analysis!.concepts.slice(0, 3).map((c) => `What is ${c.title.toLowerCase()}?`);

  return (
    <Modal statusBarTranslucent navigationBarTranslucent visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={t.backdrop}>
        <View style={[t.sheet, { height: '85%' }]}>
          <View style={t.sheetHeader}>
            <Text style={t.sheetTitle}>Ask about this {words.lecture}</Text>
            <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close">
              <Ionicons name="close" size={24} color={colors.text} />
            </Pressable>
          </View>
          <Text style={styles.askNote}>Answers come from this {words.lecture}'s transcript.</Text>

          <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" style={{ flex: 1 }} contentContainerStyle={{ gap: 10, paddingVertical: 8 }}>
            {msgs.map((m, i) => (
              <View key={i} style={[styles.bubble, m.role === 'user' ? styles.bubbleUser : styles.bubbleZuri]}>
                <Text style={[styles.bubbleText, m.role === 'user' && { color: colors['on-primary'] }]}>{m.text}</Text>
                {m.refs?.map((r) => (
                  <View key={r.start} style={{ marginTop: 8 }}>
                    <TranscriptRef seg={r} canSeek={canSeek} onSeek={onSeek} />
                  </View>
                ))}
              </View>
            ))}
          </KeyboardAwareScrollView>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
            {suggestions.map((s) => (
              <Pressable key={s} style={styles.chip} onPress={() => send(s)}>
                <Text style={styles.chipText}>{s}</Text>
              </Pressable>
            ))}
          </ScrollView>

          <View style={styles.inputRow}>
            <TextInput
              style={styles.input}
              placeholder="Ask a question…"
              placeholderTextColor={colors['text-subtle']}
              value={input}
              onChangeText={setInput}
              onSubmitEditing={() => send()}
              returnKeyType="send"
            />
            <Pressable style={styles.send} onPress={() => send()} accessibilityLabel="Send">
              <Ionicons name="arrow-up" size={20} color={colors['on-primary']} />
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}


const useStyles = makeStyles((t) => ({
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    alignSelf: 'flex-start',
    backgroundColor: t.colors.tint,
    borderRadius: t.radius.sm,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[1],
    marginBottom: t.space[4],
  },
  onlineBadgeText: { ...t.type.caption, color: t.colors.text },
  todoBox: { gap: t.space[3], backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4] , boxShadow: t.shadows.card },
  todoRow: { flexDirection: 'row', gap: t.space[3], alignItems: 'flex-start' },
  todoDue: { ...t.type.caption, color: t.colors['accent-text'], marginTop: 2 },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: t.space[3],
  },
  concept: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: t.space[4],
   boxShadow: t.shadows.card },
  conceptFull: {
    flexBasis: '100%',
  },
  conceptTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: t.space[2],
    marginBottom: t.space[2],
  },
  conceptTitle: { ...t.type.subhead,
    flex: 1,
    color: t.colors.text,
  },
  conceptSummary: { ...t.type.footnote,
    color: t.colors['text-muted'],
  },
  gap: {
    flexDirection: 'row',
    gap: t.space[3],
    backgroundColor: t.colors.tint,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.tint,
    padding: t.space[4],
    marginTop: t.space[5],
  },
  gapIcon: {
    width: 30,
    height: 30,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gapLabel: { ...t.type.eyebrow,
    color: t.colors['on-tint'],
  },
  gapTitle: { ...t.type['title-2'],
    color: t.colors.text,
    marginTop: 2,
    marginBottom: t.space[1],
  },
  gapReason: { ...t.type.footnote,
    color: t.colors['text-muted'],
  },
  gapLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    marginTop: t.space[3],
  },
  gapLinkText: { ...t.type.subhead,
    color: t.colors.text,
    textDecorationLine: 'underline',
  },
  subLabel: { ...t.type.eyebrow,
    color: t.colors['text-subtle'],
    marginTop: t.space[5],
    marginBottom: t.space[3],
  },
  ref: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: t.space[3],
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    padding: t.space[3], boxShadow: t.shadows.card
  },
  refText: { ...t.type.footnote,
    flex: 1,
    color: t.colors['text-muted'],
    fontStyle: 'italic',
  },
  dots: {
    flexDirection: 'row',
    gap: t.space[1],
    marginBottom: t.space[4],
  },
  dot: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: t.colors['surface-sunken'],
  },
  dotOn: {
    backgroundColor: t.colors.accent,
  },
  flashcard: {
    minHeight: 200,
    borderRadius: t.radius.lg,
    backgroundColor: t.colors['surface-raised'],
    padding: t.space[6],
    justifyContent: 'center',
   boxShadow: t.shadows.card },
  flashcardFlipped: {
    backgroundColor: t.colors.primary,
    borderColor: t.colors.primary,
  },
  flashTag: { ...t.type.eyebrow,
    color: t.colors['text-subtle'],
    marginBottom: t.space[3],
  },
  flashText: { ...t.type['title-2'],
    color: t.colors.text,
  },
  flashNav: {
    flexDirection: 'row',
    gap: t.space[3],
    marginTop: t.space[4],
  },
  askNote: { ...t.type.caption,
    color: t.colors['text-subtle'],
    marginTop: -8,
    marginBottom: t.space[2],
  },
  bubble: {
    maxWidth: '88%',
    borderRadius: t.radius.md,
    padding: t.space[3],
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: t.colors.primary,
  },
  bubbleZuri: {
    alignSelf: 'flex-start',
    backgroundColor: t.colors['surface-sunken'],
  },
  bubbleText: { ...t.type.footnote,
    color: t.colors.text,
  },
  chips: {
    gap: t.space[2],
    paddingVertical: t.space[2],
  },
  chip: {
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.full,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[2],
    backgroundColor: t.colors['surface-raised'],
  },
  chipText: { ...t.type.caption,
    color: t.colors.text,
  },
  inputRow: {
    flexDirection: 'row',
    gap: t.space[2],
    alignItems: 'center',
  },
  input: { ...t.type.callout,
    flex: 1,
    height: 48,
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors['surface-raised'],
    paddingHorizontal: t.space[4],
    color: t.colors.text,
  },
  send: {
    width: 48,
    height: 48,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
