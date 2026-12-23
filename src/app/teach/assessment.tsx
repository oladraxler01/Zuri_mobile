import React, { useState } from 'react';
import { Text, TextInput, Pressable, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useLecturer } from '@/context/lecturer-context';
import { ScreenShell } from '@/components/dashboard';
import { Chip } from '@/components/ui/chip';
import { DateTimeField } from '@/components/ui/date-time-field';
import { ASSESSMENT_KINDS, type AssessmentKind } from '@/types/planner';
import { useSchoolWords } from '@/context/school-words-context';
import { makeStyles, useTheme } from '@/theme';

/** Create an assessment for a course; students receive it on their Plan once delivered. */
export default function CreateAssessmentScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ courseId?: string }>();
  const { courses, addAssessment } = useLecturer();
  const [courseId, setCourseId] = useState(params.courseId ?? courses[0]?.id ?? '');
  const [kind, setKind] = useState<AssessmentKind>('assignment');
  const [title, setTitle] = useState('');
  const [due, setDue] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    d.setHours(23, 59, 0, 0);
    return d;
  });
  const [venue, setVenue] = useState('');
  const [weight, setWeight] = useState('');
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState('');
  const timed = kind === 'exam' || kind === 'test';

  const save = () => {
    if (!courseId) return setError(`Choose a ${words.course}.`);
    if (!title.trim()) return setError('Give it a title.');
    addAssessment({
      courseId,
      kind,
      title: title.trim(),
      dueAt: due.toISOString(),
      venue: timed ? venue.trim() || undefined : undefined,
      weight: parseInt(weight, 10) || undefined,
      instructions: instructions.trim() || undefined,
    });
    router.back();
  };

  return (
    <ScreenShell back eyebrow="CREATE ASSESSMENT" title="New assessment" edges={['top', 'bottom']}>
      <View>
        <Text style={styles.label}>{words.course.toUpperCase()}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {courses.map((c) => (
            <Chip key={c.id} label={c.code} on={c.id === courseId} onPress={() => setCourseId(c.id)} />
          ))}
        </ScrollView>
        <Text style={styles.label}>TYPE</Text>
        <View style={styles.wrap}>
          {ASSESSMENT_KINDS.map((k) => (
            <Chip key={k.key} label={k.label} icon={k.icon} on={kind === k.key} onPress={() => setKind(k.key)} />
          ))}
        </View>
        <Text style={styles.label}>TITLE</Text>
        <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder={`e.g. ${words.assignmentExample}`} placeholderTextColor={colors['text-subtle']} />
        <Text style={styles.label}>{timed ? 'DATE & START TIME' : 'DUE'}</Text>
        <DateTimeField value={due} onChange={setDue} />
        {timed && (
          <>
            <Text style={styles.label}>VENUE</Text>
            <TextInput style={styles.input} value={venue} onChangeText={setVenue} placeholder={`e.g. ${words.examVenueExample}`} placeholderTextColor={colors['text-subtle']} />
          </>
        )}
        <Text style={styles.label}>WEIGHT (% OF FINAL GRADE)</Text>
        <TextInput
          style={[styles.input, { width: 120 }]}
          value={weight}
          onChangeText={(t) => setWeight(t.replace(/\D/g, '').slice(0, 3))}
          keyboardType="number-pad"
          placeholder="e.g. 10"
          placeholderTextColor={colors['text-subtle']}
        />
        <Text style={styles.label}>INSTRUCTIONS FOR STUDENTS</Text>
        <TextInput
          style={[styles.input, { height: 110, paddingTop: 12 }]}
          value={instructions}
          onChangeText={setInstructions}
          multiline
          textAlignVertical="top"
          placeholder="What to submit, format, how it's marked…"
          placeholderTextColor={colors['text-subtle']}
        />
        {!!error && <Text style={styles.error}>{error}</Text>}
        <Pressable style={styles.primary} onPress={save}>
          <Text style={styles.primaryText}>Create assessment</Text>
        </Pressable>
        <Text style={styles.note}>Students get it on their Plan with reminders once their app is connected to yours.</Text>
      </View>
    </ScreenShell>
  );
}

const useStyles = makeStyles((t) => ({
  label: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginTop: t.space[5], marginBottom: t.space[2] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  input: { ...t.type.callout,
    height: 50,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors['surface-raised'],
    paddingHorizontal: t.space[4],
    color: t.colors.text,
  },
  error: { ...t.type.subhead, color: t.colors.danger, marginTop: t.space[4] },
  primary: { height: 54, borderRadius: t.radius.md, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: t.space[6] },
  primaryText: { ...t.type.subhead, color: t.colors['on-primary'] },
  note: { ...t.type.caption, color: t.colors['text-subtle'], textAlign: 'center', marginTop: t.space[3] },
}));
