import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, StatusBar } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAcademic } from '@/context/academic-context';
import { usePlanner, defaultSteps } from '@/context/planner-context';
import { Chip } from '@/components/ui/chip';
import { DateTimeField } from '@/components/ui/date-time-field';
import { ASSESSMENT_KINDS, type AssessmentKind } from '@/types/planner';
import { resolveTypedCourse } from '@/utils/course-match';
import { makeStyles, useTheme } from '@/theme';

const NEW = '__new__';

/** Add a new assignment/test/exam/project, or edit one (?id=). */
export default function EditAssessmentScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id?: string; courseId?: string; kind?: string }>();
  const { state, addCourse } = useAcademic();
  const { getAssessment, addAssessment, updateAssessment } = usePlanner();
  const existing = params.id ? getAssessment(params.id) : undefined;

  const defaultDue = () => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    d.setHours(23, 59, 0, 0);
    return d;
  };

  const [kind, setKind] = useState<AssessmentKind>(
    existing?.kind ?? (ASSESSMENT_KINDS.some((k) => k.key === params.kind) ? (params.kind as AssessmentKind) : 'assignment')
  );
  // The course to start on: the deadline's own, the one we came from, else the first.
  const preferredId = existing?.courseId ?? params.courseId;
  const hasCourse = (id?: string) => !!id && state.courses.some((c) => c.id === id);
  // null until the user taps a course, so courses that finish loading after the screen opens still get picked.
  const [chosenId, setChosenId] = useState<string | null>(null);
  const courseId = chosenId ?? (hasCourse(preferredId) ? preferredId! : existing ? NEW : (state.courses[0]?.id ?? NEW));
  // Typed course (BUG-029): "+ New course", or a deadline whose course was removed.
  const [newCode, setNewCode] = useState(existing && !hasCourse(existing.courseId) ? existing.courseCode : '');
  const [newTitle, setNewTitle] = useState('');
  const [title, setTitle] = useState(existing?.title ?? '');
  const [due, setDue] = useState<Date>(existing ? new Date(existing.dueAt) : defaultDue());
  const [venue, setVenue] = useState(existing?.venue ?? '');
  const [weight, setWeight] = useState(existing?.weight ? String(existing.weight) : '');
  const [notes, setNotes] = useState(existing?.notes ?? '');
  const [error, setError] = useState('');

  const isTimed = kind === 'exam' || kind === 'test';

  const pickCourse = (id: string) => {
    setChosenId(id);
    setError('');
  };

  const save = () => {
    const typed = courseId === NEW ? resolveTypedCourse(state.courses, newCode) : null;
    if (courseId === NEW ? !typed : !state.courses.some((c) => c.id === courseId)) return setError('Choose a course or type one.');
    if (!title.trim()) return setError('Give it a title.');
    // Only now add a typed course, so a failed save doesn't leave one behind.
    let course: { id: string; code: string } | undefined;
    if (typed) {
      course = {
        id: typed.existingId ?? addCourse({ code: typed.code, title: newTitle.trim() || typed.code, units: 3 }),
        code: typed.existingId ? state.courses.find((c) => c.id === typed.existingId)!.code : typed.code,
      };
    } else {
      course = state.courses.find((c) => c.id === courseId);
    }
    if (!course) return setError('Choose a course or type one.');
    const data = {
      kind,
      courseId: course.id,
      courseCode: course.code,
      title: title.trim(),
      dueAt: due.toISOString(),
      venue: isTimed ? venue.trim() || undefined : undefined,
      weight: weight ? Math.max(0, Math.min(100, parseInt(weight, 10) || 0)) || undefined : undefined,
      notes: notes.trim() || undefined,
    };
    if (existing) {
      updateAssessment(existing.id, {
        ...data,
        // Changing the type swaps in that type's checklist if none was ticked yet.
        steps: existing.kind !== kind && !existing.steps.some((s) => s.done) ? defaultSteps(kind) : existing.steps,
      });
      router.back();
    } else {
      const id = addAssessment(data);
      router.replace(`/assessment/${id}` as Href);
    }
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <Pressable onPress={() => router.back()} hitSlop={10} accessibilityLabel="Cancel">
          <Ionicons name="close" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>{existing ? 'Edit' : 'New deadline'}</Text>
        <Pressable onPress={save} hitSlop={10} accessibilityRole="button">
          <Text style={styles.save}>Save</Text>
        </Pressable>
      </View>

      <View style={{ flex: 1 }}>
        <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.label}>TYPE</Text>
          <View style={styles.wrap}>
            {ASSESSMENT_KINDS.map((k) => (
              <Chip key={k.key} label={k.label} icon={k.icon} on={kind === k.key} onPress={() => setKind(k.key)} />
            ))}
          </View>

          <Text style={styles.label}>COURSE</Text>
          <View style={styles.wrap}>
            {state.courses.map((c) => (
              <Chip key={c.id} label={c.code} on={courseId === c.id} onPress={() => pickCourse(c.id)} />
            ))}
            <Chip label="+ New course" on={courseId === NEW} onPress={() => pickCourse(NEW)} />
          </View>
          {courseId === NEW && (
            <View style={styles.newCourse}>
              <TextInput
                style={styles.input}
                value={newCode}
                onChangeText={(t) => {
                  setChosenId(NEW);
                  setNewCode(t);
                  setError('');
                }}
                placeholder="Course code or name, e.g. CSC 101"
                placeholderTextColor={colors['text-subtle']}
                autoCapitalize="characters"
                accessibilityLabel="Course code or name"
              />
              <TextInput
                style={styles.input}
                value={newTitle}
                onChangeText={setNewTitle}
                placeholder="Course title (optional)"
                placeholderTextColor={colors['text-subtle']}
                accessibilityLabel="Course title"
              />
              <Text style={styles.small}>It will be added to your courses too.</Text>
            </View>
          )}

          <Text style={styles.label}>TITLE</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={(t) => {
              setTitle(t);
              setError('');
            }}
            placeholder={isTimed ? 'e.g. Mid-semester exam' : 'e.g. Linked list implementation'}
            placeholderTextColor={colors['text-subtle']}
          />

          <Text style={styles.label}>{isTimed ? 'DATE & START TIME' : 'DUE'}</Text>
          <DateTimeField value={due} onChange={setDue} />

          {isTimed && (
            <>
              <Text style={styles.label}>VENUE</Text>
              <TextInput
                style={styles.input}
                value={venue}
                onChangeText={setVenue}
                placeholder="e.g. Auditorium 1"
                placeholderTextColor={colors['text-subtle']}
              />
            </>
          )}

          <Text style={styles.label}>WEIGHT (% OF FINAL GRADE, OPTIONAL)</Text>
          <TextInput
            style={[styles.input, { width: 120 }]}
            value={weight}
            onChangeText={(t) => setWeight(t.replace(/[^0-9]/g, '').slice(0, 3))}
            keyboardType="number-pad"
            placeholder="e.g. 15"
            placeholderTextColor={colors['text-subtle']}
          />

          <Text style={styles.label}>NOTES</Text>
          <TextInput
            style={[styles.input, styles.notes]}
            value={notes}
            onChangeText={setNotes}
            placeholder="Instructions, topics covered, submission link…"
            placeholderTextColor={colors['text-subtle']}
            multiline
            textAlignVertical="top"
          />

          {!!error && <Text style={styles.error}>{error}</Text>}

          <Pressable style={({ pressed }) => [styles.primary, pressed && { opacity: 0.88 }]} onPress={save}>
            <Text style={styles.primaryText}>{existing ? 'Save changes' : `Add ${ASSESSMENT_KINDS.find((k) => k.key === kind)?.label.toLowerCase()}`}</Text>
          </Pressable>
          {!existing && (
            <Text style={styles.hint}>A preparation checklist and study sessions are added automatically. You can edit both later.</Text>
          )}
        </KeyboardAwareScrollView>
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space[5],
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
  },
  topTitle: { ...t.type.subhead, color: t.colors.text },
  save: { ...t.type.subhead, color: t.colors['accent-text'] },
  scroll: { padding: t.space[5], paddingBottom: t.space[12], maxWidth: 640, width: '100%', alignSelf: 'center' },
  label: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginTop: t.space[5], marginBottom: t.space[2] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  newCourse: { gap: t.space[2], marginTop: t.space[3] },
  small: { ...t.type.caption, color: t.colors['text-subtle'] },
  input: { ...t.type.callout,
    height: 50,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors['surface-raised'],
    paddingHorizontal: t.space[4],
    color: t.colors.text,
  },
  notes: { height: 110, paddingTop: t.space[3] },
  error: { ...t.type.subhead, color: t.colors.danger, marginTop: t.space[4] },
  primary: {
    height: 54,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: t.space[6],
  },
  primaryText: { ...t.type.subhead, color: t.colors['on-primary'] },
  hint: { ...t.type.caption, color: t.colors['text-subtle'], textAlign: 'center', marginTop: t.space[3] },
}));
