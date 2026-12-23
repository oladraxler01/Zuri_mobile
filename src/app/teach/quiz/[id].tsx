import React, { useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLecturer } from '@/context/lecturer-context';
import { ScreenShell, Panel, StatusBadge } from '@/components/dashboard';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { EmptyState } from '@/components/states/state-view';
import { useSchoolWords } from '@/context/school-words-context';
import { makeStyles, useTheme } from '@/theme';

/** Review a generated quiz: rename, keep or drop questions, see answers, publish. */
export default function QuizReviewScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { quizzes, courses, saveQuiz, deleteQuiz } = useLecturer();
  const quiz = quizzes.find((q) => q.id === id);
  const [title, setTitle] = useState(quiz?.title ?? '');
  const [kept, setKept] = useState<Set<string>>(new Set(quiz?.questions.map((q) => q.id)));
  const [open, setOpen] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!quiz) {
    return (
      <ScreenShell back title="Quiz">
        <EmptyState icon="help-circle-outline" title="Quiz not found" message="It may have been deleted." />
      </ScreenShell>
    );
  }

  const course = courses.find((c) => c.id === quiz.courseId);
  const toggle = (qid: string) =>
    setKept((s) => {
      const n = new Set(s);
      n.has(qid) ? n.delete(qid) : n.add(qid);
      return n;
    });

  const save = (status: 'draft' | 'published') => {
    saveQuiz({ ...quiz, title: title.trim() || quiz.title, questions: quiz.questions.filter((q) => kept.has(q.id)), status });
    router.back();
  };

  return (
    <ScreenShell back eyebrow={`${course?.code ?? ''} · REVIEW QUIZ`} title="Review questions" edges={['top', 'bottom']}>
      <Panel>
        <Text style={styles.label}>QUIZ TITLE</Text>
        <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholderTextColor={colors['text-subtle']} />
        <View style={styles.metaRow}>
          <Text style={styles.meta}>{quiz.source}</Text>
          <StatusBadge status={quiz.status === 'published' ? 'good' : 'warning'} label={quiz.status === 'published' ? 'Published' : 'Draft'} />
        </View>
      </Panel>

      <Text style={styles.count}>
        {kept.size} of {quiz.questions.length} questions included · tap a question to see the answer
      </Text>

      {quiz.questions.map((q, idx) => {
        const on = kept.has(q.id);
        return (
          <View key={q.id} style={[styles.q, !on && styles.qOff]}>
            <View style={styles.qHead}>
              <Pressable
                onPress={() => toggle(q.id)}
                hitSlop={8}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`Include question ${idx + 1}`}
              >
                <Ionicons name={on ? 'checkbox' : 'square-outline'} size={22} color={on ? colors.success : colors['text-subtle']} />
              </Pressable>
              <Pressable style={{ flex: 1 }} onPress={() => setOpen(open === q.id ? null : q.id)}>
                <Text style={styles.qText}>
                  {idx + 1}. {q.question}
                </Text>
              </Pressable>
            </View>
            {open === q.id && (
              <View style={styles.answers}>
                {q.options.map((o, oi) => (
                  <View key={o} style={styles.opt}>
                    <Ionicons
                      name={oi === q.correctIndex ? 'checkmark-circle' : 'ellipse-outline'}
                      size={16}
                      color={oi === q.correctIndex ? colors.success : colors['text-subtle']}
                    />
                    <Text style={[styles.optText, oi === q.correctIndex && { color: colors.text, fontFamily: 'Inter_600SemiBold' }]}>{o}</Text>
                  </View>
                ))}
                {!!q.explanation && <Text style={styles.explain}>{q.explanation}</Text>}
              </View>
            )}
          </View>
        );
      })}

      <View style={styles.actions}>
        <Pressable style={[styles.primary, kept.size === 0 && { opacity: 0.4 }]} disabled={kept.size === 0} onPress={() => save('published')}>
          <Ionicons name="paper-plane-outline" size={18} color={colors['on-primary']} />
          <Text style={styles.primaryText}>{quiz.status === 'published' ? 'Update published quiz' : 'Publish to students'}</Text>
        </Pressable>
        <Pressable style={styles.secondary} onPress={() => save('draft')}>
          <Text style={styles.secondaryText}>Save as draft</Text>
        </Pressable>
        <Pressable onPress={() => setConfirmDelete(true)} style={{ alignSelf: 'center', padding: 8 }}>
          <Text style={styles.delete}>Delete quiz</Text>
        </Pressable>
      </View>
      <Text style={styles.note}>Publishing makes it available to students once the backend delivers it to their app.</Text>

      <ConfirmSheet
        visible={confirmDelete}
        title="Delete this quiz?"
        message={`This removes the quiz. The ${words.lecture} or material it came from is kept.`}
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          deleteQuiz(quiz.id);
          router.back();
        }}
      />
    </ScreenShell>
  );
}

const useStyles = makeStyles((t) => ({
  label: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginBottom: t.space[2] },
  input: { ...t.type.subhead,
    height: 48,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
    paddingHorizontal: t.space[4],
    color: t.colors.text,
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: t.space[3] },
  meta: { ...t.type.caption, flex: 1, color: t.colors['text-subtle'] },
  count: { ...t.type.caption, color: t.colors['text-subtle'] },
  q: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4] , boxShadow: t.shadows.card },
  qOff: { opacity: 0.55 },
  qHead: { flexDirection: 'row', gap: t.space[3], alignItems: 'flex-start' },
  qText: { ...t.type.subhead, color: t.colors.text },
  answers: { marginTop: t.space[3], marginLeft: t.space[8], gap: t.space[2] },
  opt: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  optText: { ...t.type.footnote, flex: 1, color: t.colors['text-muted'] },
  explain: { ...t.type.footnote, color: t.colors['text-subtle'], marginTop: t.space[1] },
  actions: { gap: t.space[3], marginTop: t.space[2] },
  primary: { height: 52, borderRadius: t.radius.md, backgroundColor: t.colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space[2] },
  primaryText: { ...t.type.subhead, color: t.colors['on-primary'] },
  secondary: { height: 52, borderRadius: t.radius.full, borderWidth: 1, borderColor: t.colors.border, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { ...t.type.subhead, color: t.colors.text },
  delete: { ...t.type.subhead, color: t.colors.danger },
  note: { ...t.type.caption, color: t.colors['text-subtle'], textAlign: 'center' },
}));
