import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { PickSheet } from '@/components/ui/pick-sheet';
import { FACULTY_OPTIONS } from '@/constants/course-catalogue';
import { useAcademic } from '@/context/academic-context';
import { BottomSheet, Text, TextField } from '@/theme';
import { levelLabel, usesLevels } from '@/utils/study-year';
import { looksLikeMatric } from '@/utils/validation';

type Typed = 'name' | 'matric' | 'department';
type Picked = 'faculty' | 'level' | 'semester';
const LEVELS = ['100L', '200L', '300L', '400L', '500L', '600L'];
const SEMESTERS = ['First Semester', 'Second Semester'] as const;
const LABEL: Record<Typed, string> = { name: 'Your name', matric: 'Matric number', department: 'Department' };
const same = (options: readonly string[]) => options.map((o) => ({ key: o, label: o }));

/**
 * Who the student is at school. Tap one row to change that one thing. Saved here and
 * sent to the Zuri account by the profile sync, now or when the phone is back online.
 */
export default function AcademicProfileScreen() {
  const { state, setAcademicInfo } = useAcademic();
  const [sheet, setSheet] = useSheet<Typed | Picked | 'verify'>();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const levels = usesLevels(state.university);
  const typed = sheet === 'name' || sheet === 'matric' || sheet === 'department' ? sheet : null;
  const close = () => setSheet(null);

  const edit = (what: Typed) => {
    setText({ name: state.studentName, matric: state.matricNumber, department: state.department }[what]);
    setError('');
    setSheet(what);
  };
  const save = () => {
    const value = text.trim();
    if (typed === 'name') {
      if (!value) return setError('Enter your name.');
      setAcademicInfo({ studentName: value });
    } else if (typed === 'department') {
      if (!value) return setError('Enter your department.');
      setAcademicInfo({ department: value });
    } else {
      if (value && !looksLikeMatric(value)) return setError('That doesn’t look like a matric number.');
      setAcademicInfo({ matricNumber: value, verification: !value ? 'unverified' : value !== state.matricNumber ? 'pending' : state.verification });
    }
    close();
  };

  return (
    <>
      <Layer leave="back" leaveTo="/you/school" title="Academic profile">
        <Rows>
          <Row icon="person-outline" title={state.studentName || 'Add your name'} hint="Name" onPress={() => edit('name')} />
          <Row
            icon="document-text-outline"
            title={state.matricNumber || 'Add your matric number'}
            hint={!state.matricNumber ? undefined : state.verification === 'verified' ? 'Verified' : 'Not verified yet'}
            onPress={() => (state.matricNumber && state.verification !== 'verified' ? setSheet('verify') : edit('matric'))}
          />
          <Row icon="location-outline" title={state.university || 'Add your university'} hint="University" onPress={() => router.push('/profile/university' as Href)} />
          <Row icon="school-outline" title={state.department || 'Add your department'} hint="Department" onPress={() => edit('department')} />
          <Row icon="business-outline" title={state.faculty || 'Choose your faculty'} hint="Faculty" onPress={() => setSheet('faculty')} />
          <Row icon="trending-up-outline" title={state.level ? levelLabel(state.level, state.university) : levels ? 'Choose your level' : 'Choose your year'} hint={levels ? 'Level' : 'Year'} onPress={() => setSheet('level')} />
          <Row icon="calendar-outline" title={state.semester || 'Choose the semester'} hint="Semester" onPress={() => setSheet('semester')} />
        </Rows>
      </Layer>
      <BottomSheet visible={!!typed} onDismiss={close} title={typed ? LABEL[typed] : ''} primary={{ label: 'Save', onPress: save }}>
        <TextField
          label={typed ? LABEL[typed] : ''}
          value={text}
          onChangeText={(v) => {
            setText(typed === 'matric' ? v.toUpperCase() : v);
            setError('');
          }}
          placeholder={typed === 'matric' ? 'e.g. VUG/CSC/21/1234' : undefined}
          autoCapitalize={typed === 'matric' ? 'characters' : 'words'}
          error={error || undefined}
          onSubmitEditing={save}
        />
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'verify'}
        onDismiss={close}
        title="Not verified yet"
        primary={{ label: 'OK', onPress: close }}
        secondary={{ label: 'Change the number', onPress: () => edit('matric') }}
      >
        <Text>Your university confirms this once it connects its records. You can use everything meanwhile.</Text>
      </BottomSheet>
      <PickSheet visible={sheet === 'faculty'} title="Your faculty" options={FACULTY_OPTIONS.map((f) => ({ key: f, label: f.replace('Faculty of ', '') }))} value={state.faculty} onPick={(faculty) => setAcademicInfo({ faculty })} onDismiss={close} />
      <PickSheet visible={sheet === 'level'} title={levels ? 'Your level' : 'Your year'} options={LEVELS.map((l) => ({ key: l, label: levelLabel(l, state.university) }))} value={state.level} onPick={(level) => setAcademicInfo({ level })} onDismiss={close} />
      <PickSheet visible={sheet === 'semester'} title="Which semester?" options={same(SEMESTERS)} value={state.semester as string} onPick={(s) => setAcademicInfo({ semester: s as (typeof SEMESTERS)[number] })} onDismiss={close} />
    </>
  );
}
