import React, { useState } from 'react';
import { View, Text, TextInput } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useInstitution } from '@/context/institution-context';
import { ScreenShell, Panel, Grid, StatTile, ListRow, Divider, StatusBadge, InfoNote } from '@/components/dashboard';
import { Segmented } from '@/components/ui/chip';
import { EmptyState } from '@/components/states/state-view';
import { SchoolState } from '@/components/admin/school-state';
import { to12h } from '@/services/lecturer-api';
import { addUnit } from '@/services/school-api';
import { Button, Chip, TextField, makeStyles, useTheme } from '@/theme';

type View_ = 'structure' | 'courses' | 'timetable';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function InstitutionAcademicsScreen() {
  const [view, setView] = useState<View_>('structure');
  return (
    <ScreenShell eyebrow="ACADEMIC MANAGEMENT" title="Academics">
      <Segmented<View_>
        options={[
          { key: 'structure', label: 'Structure' },
          { key: 'courses', label: 'Courses' },
          { key: 'timetable', label: 'Timetable' },
        ]}
        value={view}
        onChange={setView}
      />
      <SchoolState>
        {view === 'structure' && <Structure />}
        {view === 'courses' && <Courses />}
        {view === 'timetable' && <Timetable />}
      </SchoolState>
    </ScreenShell>
  );
}

function Structure() {
  const styles = useStyles();
  const { hierarchy, can } = useInstitution();
  const faculties = hierarchy?.faculties ?? [];
  const departments = faculties.flatMap((f) => f.departments);
  const programmes = departments.flatMap((d) => d.programs ?? []);

  return (
    <>
      <Grid min={150}>
        <StatTile label="Faculties" value={`${faculties.length}`} icon="business-outline" />
        <StatTile label="Departments" value={`${departments.length}`} icon="git-branch-outline" />
        <StatTile label="Programmes" value={`${programmes.length}`} icon="school-outline" />
      </Grid>

      <Panel>
        <ListRow icon="people-outline" title="Student overview" subtitle="Students at your school" onPress={() => router.push('/admin/students' as Href)} />
        <Divider />
        <ListRow icon="person-outline" title="Lecturer overview" subtitle="Who teaches what, staff ID checks" onPress={() => router.push('/admin/lecturers' as Href)} />
      </Panel>

      {can('school.manage') && <AddUnit />}

      {faculties.length ? (
        faculties.map((f) => (
          <Panel key={f.id} title={f.name} subtitle={f.code || undefined} action={{ label: 'Open', onPress: () => router.push(`/admin/faculty/${f.id}` as Href) }}>
            {f.departments.length ? (
              f.departments.map((d, i) => (
                <View key={d.id}>
                  {i > 0 && <Divider />}
                  <ListRow
                    icon="git-branch-outline"
                    title={d.name}
                    subtitle={`${(d.programs ?? []).length} ${(d.programs ?? []).length === 1 ? 'programme' : 'programmes'}`}
                  />
                </View>
              ))
            ) : (
              <Text style={styles.muted}>No departments listed yet.</Text>
            )}
          </Panel>
        ))
      ) : (
        <EmptyState compact icon="business-outline" title="No faculties yet" message="Your school's faculties and departments appear here once they're on Zuri." />
      )}
    </>
  );
}

/** The administrator adds a faculty, or a department in one, so deans and heads can be given it. */
function AddUnit() {
  const { hierarchy, institutionId, reload } = useInstitution();
  const faculties = hierarchy?.faculties ?? [];
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [faculty, setFaculty] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const save = async () => {
    setBusy(true);
    setProblem('');
    try {
      await addUnit(institutionId!, name.trim(), faculty || undefined);
      setName('');
      setOpen(false);
      await reload();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Couldn’t add it. Try again.');
    } finally {
      setBusy(false);
    }
  };
  if (!open) return <Button variant="tonal" icon="add-outline" label="Add a faculty or department" onPress={() => setOpen(true)} />;
  return (
    <Panel title="Add a faculty or department" action={{ label: 'Cancel', onPress: () => setOpen(false) }}>
      <View style={{ gap: 12 }}>
        <TextField label="Name" value={name} onChangeText={setName} placeholder="Computer Science" maxLength={200} error={problem || undefined} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Chip role="radio" label="A new faculty" selected={!faculty} onPress={() => setFaculty('')} />
          {faculties.map((f) => (
            <Chip key={f.id} role="radio" label={`Department in ${f.name}`} selected={faculty === f.id} onPress={() => setFaculty(f.id)} />
          ))}
        </View>
        <Button label="Add" loading={busy} disabled={!name.trim()} onPress={save} />
      </View>
    </Panel>
  );
}

function Courses() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { courses } = useInstitution();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const list = courses.filter((c) => !q || `${c.code} ${c.title} ${c.lecturer_name ?? ''}`.toLowerCase().includes(q));

  if (!courses.length)
    return <EmptyState compact icon="library-outline" title="No courses yet" message="Courses appear here when your lecturers add the courses they teach." />;

  return (
    <Panel title="Courses taught" subtitle={`${courses.length} on Zuri · tap to manage`}>
      <View style={styles.search}>
        <Ionicons name="search" size={16} color={colors['text-subtle']} />
        <TextInput style={styles.searchInput} value={query} onChangeText={setQuery} placeholder="Find a course, code or lecturer" placeholderTextColor={colors['text-subtle']} />
      </View>
      {list.length ? (
        list.map((c, i) => (
          <View key={c.id}>
            {i > 0 && <Divider />}
            <ListRow
              title={`${c.code} · ${c.title}`}
              subtitle={`${c.former_staff ? 'No lecturer' : c.lecturer_name || 'Lecturer (no name yet)'} · ${c.enrolled_count} enrolled`}
              right={c.former_staff ? <StatusBadge status="critical" label="Reassign" /> : undefined}
              onPress={() => router.push(`/admin/course/${c.id}` as Href)}
            />
          </View>
        ))
      ) : (
        <Text style={styles.muted}>No course matches “{query.trim()}”.</Text>
      )}
    </Panel>
  );
}

function Timetable() {
  const { courses } = useInstitution();
  const slots = courses.flatMap((c) => c.slots.map((s) => ({ ...s, course: c })));
  if (!slots.length)
    return (
      <>
        <EmptyState compact icon="calendar-outline" title="No class times yet" message="Class times appear here when lecturers add weekly times to their courses." />
        <InfoNote text="Importing the official school timetable isn't available yet." />
      </>
    );
  return (
    <>
      {DAYS.map((day) => {
        const today = slots.filter((s) => s.day === day).sort((a, b) => a.start_time.localeCompare(b.start_time));
        if (!today.length) return null;
        return (
          <Panel key={day} title={day}>
            {today.map((s, i) => (
              <View key={s.id}>
                {i > 0 && <Divider />}
                <ListRow
                  icon="time-outline"
                  title={`${to12h(s.start_time)} – ${to12h(s.end_time)} · ${s.course.code}`}
                  subtitle={[s.course.title, s.venue].filter(Boolean).join(' · ')}
                  onPress={() => router.push(`/admin/course/${s.course.id}` as Href)}
                />
              </View>
            ))}
          </Panel>
        );
      })}
      <InfoNote text="Class times come from what each lecturer entered. Importing the official school timetable isn't available yet." />
    </>
  );
}

const useStyles = makeStyles((t) => ({
  muted: { ...t.type.footnote, color: t.colors['text-subtle'] },
  search: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radius.md, paddingHorizontal: t.space[3], height: 44, marginBottom: t.space[2] },
  searchInput: { ...t.type.footnote, flex: 1, color: t.colors.text },
}));
