import React, { useState } from 'react';
import { Linking, Share } from 'react-native';
import { router, type Href } from 'expo-router';
import { UniversityPicker } from '@/components/account/university-picker';
import { Layer, OneNumber, Row, Rows, Statement, TextLink, type IconName } from '@/components/layers';
import { Choices } from '@/components/ui/choices';
import { useAcademic } from '@/context/academic-context';
import { useMaterials } from '@/context/materials-context';
import { useClassPacks } from '@/hooks/use-class-packs';
import { askFirst } from '@/services/ask-first';
import {
  addClassFile, classMessage, fillClass, leaveClass, removeClassCourse, removeClassFile, reportClassFile, startClass, whatsInside, type ClassPack, type PackFile, type TaskKey,
} from '@/services/class-pack-api';
import { sharedFileUrl } from '@/services/sharing-api';
import { BottomSheet, Button, Skeleton, Text, TextField } from '@/theme';

type Packs = ReturnType<typeof useClassPacks>;

/** One small screen for the whole thing: a course rep's class, or the class a student is in. */
export default function ClassScreen() {
  const all = useClassPacks();
  const [starting, setStarting] = useState(false);
  const [packId, setPackId] = useState<string | null>(null);
  const [courseId, setCourseId] = useState<string | null>(null);
  const pack = all.packs.find((p) => p.id === packId) ?? all.packs[0];
  const course = pack?.courses.find((c) => c.id === courseId);

  if (starting) return <StartClass all={all} onLeave={() => setStarting(false)} />;
  if (!pack) return <NoClass all={all} onStart={() => setStarting(true)} />;
  if (course) return <CourseFiles key={course.id} all={all} pack={pack} course={course} onLeave={() => setCourseId(null)} />;
  return (
    <Layer leave="back" leaveTo="/(tabs)" title={pack.name} label={pack.school} onRefresh={all.load} footer={pack.role === 'rep' && pack.status === 'approved' ? <Button label="Send the class link" onPress={() => Share.share({ message: classMessage(pack) }).catch(() => {})} block /> : undefined}>
      {all.packs.length > 1 && <Choices options={all.packs.map((p) => ({ key: p.id, label: p.name }))} value={pack.id} onChange={setPackId} />}
      {pack.role === 'rep' ? <RepSide all={all} pack={pack} onCourse={setCourseId} /> : <Courses pack={pack} onCourse={setCourseId} />}
      {pack.role === 'student' && (
        <TextLink
          tone="text-muted"
          label="Leave this class"
          onPress={() =>
            askFirst('Leave this class?', 'You keep your courses and timetable. New notes and changes stop.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Leave', style: 'destructive', onPress: () => all.act('leave', () => leaveClass(pack.id)) },
            ])
          }
        />
      )}
      {!all.packs.some((p) => p.role === 'rep') && <TextLink label="I’m a course rep" onPress={() => setStarting(true)} />}
      {all.canApprove && <Row icon="shield-checkmark-outline" title="All classes" hint="Approve new ones" onPress={() => router.push('/class/review' as Href)} />}
    </Layer>
  );
}

function NoClass({ all, onStart }: { all: Packs; onStart: () => void }) {
  if (all.loading) {
    return (
      <Layer leave="back" leaveTo="/(tabs)">
        <Skeleton height={34} width="60%" />
        <Skeleton height={60} />
        <Skeleton height={60} />
      </Layer>
    );
  }
  if (all.failed || !all.isOnline) {
    return (
      <Layer focus leave="back" leaveTo="/(tabs)" footer={all.isOnline ? <Button label="Try again" onPress={all.load} block /> : undefined}>
        <Statement>{all.isOnline ? 'Your class didn’t load' : 'You’re offline'}</Statement>
        <Text color="text-muted">{all.isOnline ? 'Check your connection and try again.' : 'Your class needs a connection the first time.'}</Text>
      </Layer>
    );
  }
  return (
    <Layer focus leave="back" leaveTo="/(tabs)" footer={<Button label="Set up my class" onPress={onStart} block />}>
      <Statement>Are you the course rep?</Statement>
      <Text color="text-muted">Set up your class once. Everyone gets the courses, timetable and notes from one link.</Text>
      <Text color="text-muted">Not a rep? Ask yours for the class link.</Text>
      {all.canApprove && <TextLink label="All classes" onPress={() => router.push('/class/review' as Href)} />}
    </Layer>
  );
}

const LEVELS = [100, 200, 300, 400, 500, 600];

function StartClass({ all, onLeave }: { all: Packs; onLeave: () => void }) {
  const { state, syncFromServer } = useAcademic();
  const [school, setSchool] = useState(state.university ?? '');
  const [department, setDepartment] = useState(state.department ?? '');
  const [level, setLevel] = useState(parseInt(state.level ?? '', 10) || 0);

  if (!school) {
    return (
      <Layer leave="back" onLeave={onLeave} title="Which university?">
        <UniversityPicker onPick={(u) => setSchool(u.name)} />
      </Layer>
    );
  }
  const start = async () => {
    const ok = await all.act('start', async () => {
      const pack = await startClass({ institution_name: school, department: department.trim(), level });
      await syncFromServer().catch(() => {}); // courses added on this phone reach the server first
      if (state.courses.length) await fillClass(pack.id).catch(() => {}); // the checklist asks again
    });
    if (ok) onLeave();
  };
  return (
    <Layer leave="back" onLeave={onLeave} title="Your class" footer={<Button label="Start" onPress={start} loading={all.busy === 'start'} disabled={!department.trim() || !level} block />}>
      <Row icon="school-outline" title={school} hint="Change" onPress={() => setSchool('')} />
      <TextField label="Department" value={department} onChangeText={setDepartment} placeholder="Computer Science" autoCapitalize="words" maxLength={120} />
      <Choices label="Level" options={LEVELS.map((l) => ({ key: String(l), label: String(l) }))} value={String(level)} onChange={(l) => setLevel(Number(l))} />
    </Layer>
  );
}

function RepSide({ all, pack, onCourse }: { all: Packs; pack: ClassPack; onCourse: (id: string) => void }) {
  const { state, syncFromServer } = useAcademic();
  const update = () =>
    all.act('fill', async () => {
      await syncFromServer().catch(() => {});
      await fillClass(pack.id);
    });
  const task = (key: TaskKey) => pack.tasks?.find((t) => t.key === key);
  const step = (key: TaskKey, title: string, hint: string, onPress?: () => void) => {
    const t = task(key);
    const icon: IconName = t?.done ? 'checkmark-circle' : 'ellipse-outline';
    return <Row icon={icon} title={title} hint={hint} onPress={onPress} accessibilityLabel={`${title}, ${t?.done ? 'done' : 'to do'}, ${hint}`} />;
  };
  if (pack.status === 'declined') return <Text color="text-muted">This class wasn’t approved. Write to support@zurilearn.com if that’s a mistake.</Text>;
  const withNotes = task('notes');
  const mates = task('members');
  return (
    <>
      {pack.status === 'approved' && <OneNumber value={String(pack.members ?? 0)} label={`${pack.members === 1 ? 'classmate' : 'classmates'} in, ${pack.active ?? 0} active this week`} />}
      <Rows>
        {step('courses', 'Courses and timetable', all.busy === 'fill' ? 'Copying yours…' : task('courses')?.done ? 'Tap to copy your latest changes' : 'Copy them from your own', state.courses.length ? update : () => router.push('/onboarding/student-timetable' as Href))}
        {step('notes', 'Notes', `${withNotes?.count ?? 0} of ${withNotes?.target ?? 3} courses have some`)}
        {step('approved', 'Approval', pack.status === 'approved' ? 'Your link works' : 'Zuri is checking your class. We’ll tell you.')}
        {step('members', 'Bring your class in', `${mates?.count ?? 0} of ${mates?.target ?? 20} classmates`)}
      </Rows>
      <Courses pack={pack} onCourse={onCourse} />
      <Row icon="people-outline" title="People" hint="Add another course rep" onPress={() => router.push({ pathname: '/class/people', params: { id: pack.id } } as unknown as Href)} />
    </>
  );
}

function Courses({ pack, onCourse }: { pack: ClassPack; onCourse: (id: string) => void }) {
  if (!pack.courses.length) return <Text color="text-muted">No courses yet.</Text>;
  return (
    <>
      <Text variant="headline">{whatsInside({ courses: pack.courses, files: pack.files.length })}</Text>
      <Rows>
        {pack.courses.map((c) => (
          <Row key={c.id} icon="book-outline" title={c.code ?? c.title} hint={c.files ? `${c.files} ${c.files === 1 ? 'note' : 'notes'}` : pack.role === 'rep' ? 'Add notes' : 'No notes yet'} onPress={() => onCourse(c.id)} />
        ))}
      </Rows>
    </>
  );
}

function CourseFiles({ all, pack, course, onLeave }: { all: Packs; pack: ClassPack; course: ClassPack['courses'][number]; onLeave: () => void }) {
  const { state } = useAcademic();
  const { materials } = useMaterials();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<PackFile | null>(null);
  const [reason, setReason] = useState<string | null>(null);
  const rep = pack.role === 'rep';
  const files = pack.files.filter((f) => f.pack_course_id === course.id);
  const here = new Set(files.map((f) => f.material_id));
  const local = state.courses.find((c) => c.serverId && c.serverId === course.my_course_id);
  // This course's own files first. Past questions belong in Zuri's question bank, not here.
  const mine = materials
    .filter((m) => m.serverId && m.uploaded && !here.has(m.serverId) && m.category !== 'past-questions')
    .sort((a, b) => Number(b.courseId === local?.id) - Number(a.courseId === local?.id));
  const close = () => {
    setOpen(null);
    setReason(null);
  };

  return (
    <>
      <Layer leave="back" onLeave={onLeave} title={course.code ?? course.title} footer={rep ? <Button label="Add notes" onPress={() => setAdding(true)} block /> : undefined}>
        {!!course.code && <Text color="text-muted">{course.title}</Text>}
        {!files.length && <Text color="text-muted">{rep ? 'Add notes or slides you’ve uploaded. Your class can open them.' : 'Your course rep hasn’t added notes here yet.'}</Text>}
        <Rows>
          {files.map((f) => (
            <Row key={f.id} icon="document-text-outline" title={f.title} onPress={() => setOpen(f)} />
          ))}
        </Rows>
        {rep && (
          <TextLink
            tone="danger"
            label="Remove this course"
            onPress={() =>
              askFirst('Remove this course?', 'It leaves the class. Classmates’ own changes stay.', [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Remove', style: 'destructive', onPress: () => all.act('course', () => removeClassCourse(pack.id, course.id)).then((ok) => ok && onLeave()) },
              ])
            }
          />
        )}
      </Layer>
      <BottomSheet visible={adding} onDismiss={() => setAdding(false)} title="Add notes">
        <Rows>
          <Row
            icon="cloud-upload-outline"
            title="Upload a new file"
            hint="Then come back and add it"
            onPress={() => {
              setAdding(false);
              router.push({ pathname: '/material/new', params: local ? { courseId: local.id } : {} } as unknown as Href);
            }}
          />
          {mine.slice(0, 20).map((m) => (
            <Row
              key={m.id}
              icon="document-text-outline"
              title={m.analysis?.title ?? m.name}
              hint={m.courseCode}
              onPress={() => {
                setAdding(false);
                all.act('file', () => addClassFile(pack.id, { pack_course_id: course.id, material_id: m.serverId! }));
              }}
            />
          ))}
        </Rows>
      </BottomSheet>
      <BottomSheet
        visible={!!open}
        onDismiss={close}
        title={reason === null ? (open?.title ?? '') : 'Report this file'}
        primary={
          reason === null
            ? { label: 'Open', disabled: !all.isOnline, onPress: () => { const f = open!; close(); all.act('open', async () => Linking.openURL(await sharedFileUrl(f.material_id))); } }
            : { label: 'Send report', disabled: !reason.trim(), onPress: () => { const f = open!; const why = reason.trim(); close(); all.act('report', () => reportClassFile(pack.id, f.id, why)).then((ok) => ok && askFirst('Report sent', 'Thanks. Zuri will review it.')); } }
        }
      >
        {reason !== null ? (
          <TextField label="What’s wrong?" value={reason} onChangeText={setReason} maxLength={500} placeholder="e.g. Not ours to share" multiline />
        ) : (
          <Rows>
            {rep && <Row icon="trash-outline" title="Remove from the class" onPress={() => { const f = open!; close(); all.act('file', () => removeClassFile(pack.id, f.id)); }} />}
            {!open?.mine && <Row icon="flag-outline" title="Report this file" onPress={() => setReason('')} />}
          </Rows>
        )}
      </BottomSheet>
    </>
  );
}
