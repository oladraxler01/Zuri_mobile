import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, StatusBar, TextInput } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAcademic } from '@/context/academic-context';
import { usePlanner } from '@/context/planner-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { kindMeta, urgencyColor } from '@/components/planner/assessment-card';
import { LectureCard } from '@/components/lecture/lecture-card';
import { MaterialCard } from '@/components/materials/material-card';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { StateView } from '@/components/states/state-view';
import { buildStudyPlan, describeDue, formatDue } from '@/utils/planner';
import { formatDuration } from '@/utils/time';
import { makeStyles, useTheme } from '@/theme';

export default function AssessmentScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useAcademic();
  const planner = usePlanner();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const a = planner.getAssessment(id);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newStep, setNewStep] = useState('');

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)/plan' as Href));

  const plan = useMemo(
    () => buildStudyPlan(planner.assessments, state.preferences.weeklyStudyHours, 14).filter((b) => b.assessmentId === id),
    [planner.assessments, state.preferences.weeklyStudyHours, id]
  );

  if (!a) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center' }]}>
        <StateView icon="trash-outline" title="Not found" message="This item was deleted." primary={{ label: 'Go back', onPress: goBack }} />
      </SafeAreaView>
    );
  }

  const meta = kindMeta(a.kind);
  const timed = a.kind === 'exam' || a.kind === 'test';
  const course = state.courses.find((c) => c.id === a.courseId);
  const courseLectures = lectures
    .filter((l) => l.courseId === a.courseId && l.status === 'ready')
    .sort((x, y) => y.createdAt.localeCompare(x.createdAt));
  const courseMaterials = materials
    .filter((m) => m.courseId === a.courseId)
    .sort((x, y) => (timed && x.category === 'past-questions' ? -1 : timed && y.category === 'past-questions' ? 1 : 0));
  const topics = Array.from(
    new Map(courseLectures.flatMap((l) => l.analysis?.concepts ?? []).map((c) => [c.title.toLowerCase(), c.title])).values()
  );
  const gaps = courseLectures.map((l) => l.analysis?.knowledgeGap).filter(Boolean);
  const done = a.steps.filter((s) => s.done).length;
  const color = urgencyColor(a);

  const addStep = () => {
    const text = newStep.trim();
    if (!text) return;
    planner.updateAssessment(a.id, {
      steps: [...a.steps, { id: `s_${Date.now().toString(36)}`, text, done: false }],
      status: a.status === 'done' ? 'in-progress' : a.status,
    });
    setNewStep('');
  };

  const toggleDone = () => {
    const markDone = a.status !== 'done';
    planner.updateAssessment(a.id, {
      status: markDone ? 'done' : 'todo',
      steps: a.steps.map((s) => ({ ...s, done: markDone })),
    });
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <Pressable onPress={goBack} hitSlop={10} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <View style={styles.topActions}>
          <Pressable
            onPress={() => router.push({ pathname: '/assessment/edit', params: { id: a.id } } as any)}
            hitSlop={10}
            accessibilityLabel="Edit"
          >
            <Ionicons name="create-outline" size={21} color={colors['text-muted']} />
          </Pressable>
          <Pressable onPress={() => setConfirmDelete(true)} hitSlop={10} accessibilityLabel="Delete">
            <Ionicons name="trash-outline" size={20} color={colors['text-muted']} />
          </Pressable>
        </View>
      </View>

      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.hero}>
          <Text style={styles.heroEyebrow}>
            {a.courseCode} · {meta.label.toUpperCase()}
            {a.weight ? ` · ${a.weight}% OF GRADE` : ''}
          </Text>
          <Text style={styles.heroTitle}>{a.title}</Text>
          <View style={styles.facts}>
            <View style={[styles.dueBadge, { borderColor: color }]}>
              <Ionicons name="time-outline" size={14} color={color} />
              <Text style={[styles.dueText, { color }]}>{a.status === 'done' ? 'Completed' : describeDue(a)}</Text>
            </View>
          </View>
          <Text style={styles.heroMeta}>{formatDue(a.dueAt)}</Text>
          {!!a.venue && (
            <View style={styles.venueRow}>
              <Ionicons name="location-outline" size={14} color={colors['text-on-inverse-muted']} />
              <Text style={styles.heroMeta}>{a.venue}</Text>
            </View>
          )}
          {course?.lecturer && <Text style={styles.heroMeta}>{course.lecturer}</Text>}
        </View>

        {!!a.notes && (
          <>
            <Text style={styles.section}>Details</Text>
            <Text style={styles.body}>{a.notes}</Text>
          </>
        )}

        {/* Preparation checklist */}
        <View style={styles.sectionRow}>
          <Text style={styles.section}>Preparation</Text>
          <Text style={styles.count}>
            {done}/{a.steps.length} done
          </Text>
        </View>
        <View style={styles.card}>
          {a.steps.map((s) => (
            <Pressable
              key={s.id}
              style={styles.step}
              onPress={() => planner.toggleStep(a.id, s.id)}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: s.done }}
            >
              <Ionicons name={s.done ? 'checkbox' : 'square-outline'} size={22} color={s.done ? colors.success : colors['text-subtle']} />
              <Text style={[styles.stepText, s.done && styles.stepDone]}>{s.text}</Text>
            </Pressable>
          ))}
          <View style={styles.addStepRow}>
            <TextInput
              style={styles.addStepInput}
              value={newStep}
              onChangeText={setNewStep}
              placeholder="Add a step"
              placeholderTextColor={colors['text-subtle']}
              onSubmitEditing={addStep}
              returnKeyType="done"
            />
            <Pressable onPress={addStep} hitSlop={8} accessibilityLabel="Add step">
              <Ionicons name="add-circle" size={26} color={colors.text} />
            </Pressable>
          </View>
        </View>
        <Pressable style={({ pressed }) => [styles.doneBtn, a.status === 'done' && styles.doneBtnOn, pressed && { opacity: 0.88 }]} onPress={toggleDone}>
          <Ionicons name={a.status === 'done' ? 'refresh' : 'checkmark-done'} size={18} color={a.status === 'done' ? colors.text : colors['on-primary']} />
          <Text style={[styles.doneText, a.status === 'done' && { color: colors.text }]}>
            {a.status === 'done' ? 'Mark as not done' : timed ? 'Mark as sat' : 'Mark as submitted'}
          </Text>
        </Pressable>

        {/* Study plan */}
        {a.status !== 'done' && plan.length > 0 && (
          <>
            <Text style={styles.section}>Your study sessions</Text>
            <View style={styles.card}>
              {plan.map((b) => (
                <View key={b.date} style={styles.planRow}>
                  <Text style={styles.planDate}>
                    {new Date(`${b.date}T00:00:00`).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' })}
                  </Text>
                  <Text style={styles.planMins}>{formatDuration(b.minutes * 60)}</Text>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Exam prep: topics + weak spots */}
        {timed && (topics.length > 0 || gaps.length > 0) && (
          <>
            <Text style={styles.section}>Topics to revise</Text>
            <View style={styles.topicWrap}>
              {topics.map((t) => (
                <View key={t} style={styles.topic}>
                  <Text style={styles.topicText}>{t}</Text>
                </View>
              ))}
            </View>
            {gaps.map((g) => (
              <View key={g!.concept} style={styles.gap}>
                <Ionicons name="flag" size={14} color={colors.danger} />
                <Text style={styles.gapText}>
                  <Text style={{ fontFamily: 'Inter_600SemiBold' }}>{g!.concept}: </Text>
                  {g!.reason}
                </Text>
              </View>
            ))}
          </>
        )}

        {/* Related materials */}
        <View style={styles.sectionRow}>
          <Text style={styles.section}>{timed ? 'Past questions & materials' : 'Course materials'}</Text>
          <Pressable onPress={() => router.push({ pathname: '/materials', params: { courseId: a.courseId, upload: '1' } } as any)}>
            <Text style={styles.link}>Upload</Text>
          </Pressable>
        </View>
        {courseMaterials.length ? (
          <View style={{ gap: 10 }}>
            {courseMaterials.slice(0, 4).map((m) => (
              <MaterialCard key={m.id} m={m} showCourse={false} />
            ))}
          </View>
        ) : (
          <Text style={styles.muted}>No materials for {a.courseCode} yet. Upload notes or past questions to study from them here.</Text>
        )}

        {/* Related lectures */}
        <Text style={styles.section}>From your lectures</Text>
        {courseLectures.length ? (
          <View style={{ gap: 10 }}>
            {courseLectures.slice(0, 3).map((l) => (
              <LectureCard key={l.id} lecture={l} showCourse={false} />
            ))}
          </View>
        ) : (
          <Text style={styles.muted}>No processed {a.courseCode} lectures yet.</Text>
        )}

        <Pressable
          style={({ pressed }) => [styles.askBtn, pressed && { opacity: 0.88 }]}
          onPress={() => router.push({ pathname: '/ask', params: { courseId: a.courseId, q: a.title } } as any)}
        >
          <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors['on-tint']} />
          <Text style={styles.askText}>Ask about this {meta.label.toLowerCase()}</Text>
        </Pressable>
      </KeyboardAwareScrollView>

      <ConfirmSheet
        visible={confirmDelete}
        title={`Delete this ${meta.label.toLowerCase()}?`}
        message="Its checklist and reminders will be removed."
        confirmLabel="Delete"
        destructive
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          const id = a.id;
          goBack();
          planner.deleteAssessment(id);
        }}
      />
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: { height: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: t.space[5] },
  topActions: { flexDirection: 'row', gap: t.space[5] },
  scroll: { padding: t.space[5], paddingTop: t.space[1], paddingBottom: t.space[12], maxWidth: 640, width: '100%', alignSelf: 'center' },
  hero: { backgroundColor: t.colors.primary, borderRadius: t.radius.lg, padding: t.space[6], gap: t.space[1] },
  heroEyebrow: { ...t.type.eyebrow, color: t.colors.accent },
  heroTitle: { ...t.type['title-1'], color: t.colors['on-primary'], marginTop: t.space[1], marginBottom: t.space[2] },
  facts: { flexDirection: 'row', marginBottom: t.space[2] },
  dueBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.full,
    borderWidth: 1.5,
    paddingHorizontal: t.space[3],
    paddingVertical: t.space[1],
  },
  dueText: { ...t.type.caption, },
  heroMeta: { ...t.type.footnote, color: t.colors['text-on-inverse-muted'] },
  venueRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  section: { ...t.type['title-2'], color: t.colors.text, marginTop: t.space[6], marginBottom: t.space[3] },
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  count: { ...t.type.caption, color: t.colors['text-subtle'] },
  link: { ...t.type.caption, color: t.colors['accent-text'] },
  body: { ...t.type.callout, color: t.colors['text-muted'] },
  muted: { ...t.type.footnote, color: t.colors['text-subtle'] },
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, paddingHorizontal: t.space[4], paddingVertical: t.space[1] , boxShadow: t.shadows.card },
  step: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingVertical: t.space[3], borderBottomWidth: 1, borderBottomColor: t.colors.border },
  stepText: { ...t.type.callout, flex: 1, color: t.colors.text },
  stepDone: { color: t.colors['text-subtle'], textDecorationLine: 'line-through' },
  addStepRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingVertical: t.space[2] },
  addStepInput: { ...t.type.callout, flex: 1, height: 40, color: t.colors.text },
  doneBtn: {
    height: 50,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
    marginTop: t.space[3],
  },
  doneBtnOn: { backgroundColor: t.colors['surface-raised'], borderWidth: 1, borderColor: t.colors.border },
  doneText: { ...t.type.subhead, color: t.colors['on-primary'] },
  planRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: t.space[3], borderBottomWidth: 1, borderBottomColor: t.colors.border },
  planDate: { ...t.type.subhead, color: t.colors.text },
  planMins: { ...t.type.caption, color: t.colors.success },
  topicWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  topic: { backgroundColor: t.colors['surface-sunken'], borderRadius: t.radius.full, paddingHorizontal: t.space[3], paddingVertical: t.space[2] },
  topicText: { ...t.type.caption, color: t.colors.text },
  gap: { flexDirection: 'row', gap: t.space[2], alignItems: 'flex-start', backgroundColor: t.colors['danger-container'], borderRadius: t.radius.md, padding: t.space[3], marginTop: t.space[3] },
  gapText: { ...t.type.footnote, flex: 1, color: t.colors['text-muted'] },
  askBtn: {
    height: 52,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.accent,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
    marginTop: t.space[6],
  },
  askText: { ...t.type.subhead, color: t.colors['on-tint'] },
}));
