import React, { useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAcademic } from '@/context/academic-context';
import { ScreenShell, Panel, StatusBadge } from '@/components/dashboard';
import { Chip } from '@/components/ui/chip';
import { FACULTY_OPTIONS } from '@/constants/course-catalogue';
import { looksLikeMatric } from '@/utils/validation';
import { lightColors, makeStyles, useTheme } from '@/theme';

const LEVELS = ['100L', '200L', '300L', '400L', '500L'];

/** Edit academic identity: name, matric number (verification), faculty, department, level, semester. */
export default function AcademicProfileScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { state, setAcademicInfo } = useAcademic();
  const [name, setName] = useState(state.studentName);
  const [matric, setMatric] = useState(state.matricNumber);
  const [faculty, setFaculty] = useState(state.faculty);
  const [department, setDepartment] = useState(state.department);
  const [level, setLevel] = useState(state.level);
  const [semester, setSemester] = useState(state.semester);
  const [error, setError] = useState('');

  const save = () => {
    if (!name.trim()) return setError('Enter your name.');
    if (matric.trim() && !looksLikeMatric(matric)) return setError('That doesn’t look like a matric number.');
    const matricChanged = matric.trim() !== state.matricNumber;
    setAcademicInfo({
      studentName: name.trim(),
      matricNumber: matric.trim(),
      verification: !matric.trim() ? 'unverified' : matricChanged ? 'pending' : state.verification,
      faculty,
      department: department.trim(),
      level,
      semester,
    });

    // Saved to the Zuri account by the profile sync (services/phase3/profile.ts):
    // straight away when online, otherwise as soon as the phone is back online.
    router.back();
  };

  return (
    <ScreenShell back eyebrow="PROFILE" title="Academic profile" edges={['top', 'bottom']}>
      <Panel>
        <Field label="FULL NAME" value={name} onChange={setName} />
        <Text style={styles.label}>MATRIC NUMBER</Text>
        <TextInput style={styles.input} value={matric} onChangeText={(v) => setMatric(v.toUpperCase())} autoCapitalize="characters" placeholder="e.g. VUG/CSC/21/1234" placeholderTextColor={colors['text-subtle']} />
        <View style={{ marginTop: 8, alignSelf: 'flex-start' }}>
          <StatusBadge
            status={state.verification === 'verified' ? 'good' : state.verification === 'pending' ? 'warning' : 'critical'}
            label={state.verification === 'verified' ? 'Verified' : state.verification === 'pending' ? 'Verification pending' : 'Not verified'}
          />
        </View>
        <Text style={styles.hint}>Your university confirms the matric number once your account is connected to its records.</Text>
      </Panel>

      <Panel>
        <Text style={[styles.label, { marginTop: 0 }]}>UNIVERSITY</Text>
        <Text style={styles.value}>{state.university}</Text>
        <Text style={styles.label}>FACULTY</Text>
        <View style={styles.wrap}>
          {FACULTY_OPTIONS.map((f) => (
            <Chip key={f} label={f.replace('Faculty of ', '')} on={faculty === f} onPress={() => setFaculty(f)} />
          ))}
        </View>
        <Field label="DEPARTMENT" value={department} onChange={setDepartment} />
        <Text style={styles.label}>LEVEL</Text>
        <View style={styles.wrap}>
          {LEVELS.map((l) => (
            <Chip key={l} label={l} on={level === l} onPress={() => setLevel(l)} />
          ))}
        </View>
        <Text style={styles.label}>SEMESTER</Text>
        <View style={styles.wrap}>
          {(['First Semester', 'Second Semester'] as const).map((s) => (
            <Chip key={s} label={s} on={semester === s} onPress={() => setSemester(s)} />
          ))}
        </View>
      </Panel>

      {!!error && <Text style={styles.error}>{error}</Text>}
      <Pressable style={styles.primary} onPress={save}>
        <Ionicons name="checkmark" size={18} color={lightColors['on-primary']} />
        <Text style={styles.primaryText}>Save changes</Text>
      </Pressable>
    </ScreenShell>
  );
}

function Field({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <>
      <Text style={styles.label}>{label}</Text>
      <TextInput style={styles.input} value={value} onChangeText={onChange} placeholderTextColor={colors['text-subtle']} />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  label: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginTop: t.space[4], marginBottom: t.space[2] },
  input: { ...t.type.callout, height: 48, borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors.border, backgroundColor: t.colors.surface, paddingHorizontal: t.space[4], color: t.colors.text },
  value: { ...t.type.subhead, color: t.colors.text },
  hint: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: t.space[2] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  error: { ...t.type.subhead, color: t.colors.danger },
  primary: { height: 52, borderRadius: t.radius.md, backgroundColor: t.colors.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space[2] },
  primaryText: { ...t.type.subhead, color: t.colors['on-primary'] },
}));
