import React, { useState } from 'react';
import { Linking, Share } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { BubbleCourses } from '@/components/bubbles/bubble-courses';
import { ReportSheet } from '@/components/bubbles/report-sheet';
import { useSendFile } from '@/components/bubbles/send-file';
import { Layer, leaveLayer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { useMaterials } from '@/context/materials-context';
import { useNetwork } from '@/context/network-context';
import { useClassPacks } from '@/hooks/use-class-packs';
import { askFirst } from '@/services/ask-first';
import {
  addClassFile, bubbleMessage, changeBubble, deleteBubble, leaveClass, removeClassCourse, removeClassFile, reportBubble, reportClassFile, whatsInside, type ClassPack, type PackFile,
} from '@/services/class-pack-api';
import { contactAction } from '@/services/people-api';
import { sharedFileUrl } from '@/services/sharing-api';
import { BottomSheet, Button, Skeleton, Text, TextField } from '@/theme';

type Bubbles = ReturnType<typeof useClassPacks>;
type Course = ClassPack['courses'][number];

/** One bubble: what's in it, its link, and what its owner or a member can do about it. */
export default function BubbleScreen() {
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const all = useClassPacks();
  const pack = all.packs.find((p) => p.id === String(id));
  const [courseId, setCourseId] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [sheet, setSheet] = useState<'more' | 'rename' | 'report' | null>(null);
  const [name, setName] = useState('');
  const course = pack?.courses.find((c) => c.id === courseId);

  if (!pack) {
    const waiting = all.asking || all.busy !== null;
    const gone = all.loaded;
    return (
      <Layer focus={!waiting} leave="back" leaveTo="/class" footer={!waiting && !gone && all.isOnline ? <Button label="Try again" onPress={all.load} block /> : undefined}>
        {waiting ? (
          <>
            <Skeleton height={34} width="60%" />
            <Skeleton height={60} />
          </>
        ) : (
          <>
            <Statement>{gone ? 'This bubble is gone' : all.isOnline ? 'This didn’t load' : 'You’re offline'}</Statement>
            <Text color="text-muted">{gone ? 'You left it, or its owner deleted it. Courses you added are still yours.' : 'Check your connection and try again.'}</Text>
          </>
        )}
      </Layer>
    );
  }
  const looksAfter = pack.role === 'rep' && pack.status !== 'declined';
  const canAdd = looksAfter && pack.status === 'approved';
  if (choosing && canAdd) return <BubbleCourses all={all} pack={pack} onLeave={() => setChoosing(false)} />;
  if (course) return <Files key={course.id} all={all} pack={pack} course={course} canAdd={canAdd} onLeave={() => setCourseId(null)} />;

  const share = () => Share.share({ message: bubbleMessage(pack) }).catch(() => {});
  const gone = (key: string, fn: () => Promise<unknown>) => all.act(key, fn).then((ok) => ok && leaveLayer('/class'));
  const sure = (title: string, body: string, yes: string, go: () => void) => askFirst(title, body, [{ text: 'Cancel', style: 'cancel' }, { text: yes, style: 'destructive', onPress: go }]);
  const from = (go: () => void) => () => {
    setSheet(null);
    go();
  };
  const loose = pack.files.filter((f) => !f.pack_course_id);
  const inside = whatsInside({ courses: pack.courses, files: pack.files.length });

  return (
    <>
      <Layer
        leave="back"
        leaveTo="/class"
        label={pack.is_owner ? 'Your bubble' : `By ${pack.owner}`}
        title={pack.name}
        onRefresh={all.load}
        footer={pack.status === 'approved' && !pack.link_off ? <Button label="Share link" onPress={share} block /> : undefined}
      >
        {pack.status === 'paused' && <Text color="text-muted">Paused while Zuri looks at a report. What’s here still opens. Nothing new can be added yet.</Text>}
        {pack.status === 'declined' && <Text color="text-muted">Zuri closed this bubble. Write to support@zurilearn.com if that’s a mistake.</Text>}
        {pack.status === 'approved' && pack.link_off && <Text color="text-muted">{pack.is_owner ? 'Its link is off, so nobody new can add it. Turn it on in More.' : 'Its link is off, so nobody new can add it.'}</Text>}
        {looksAfter && !!pack.members && <Text color="text-muted">{`${pack.members} ${pack.members === 1 ? 'person has' : 'people have'} added it.`}</Text>}
        {!inside && <Text color="text-muted">{canAdd ? 'Nothing here yet, and that’s fine: the link already works. Everyone who adds it hears when you put something in.' : 'Nothing here yet. Your phone tells you when something comes.'}</Text>}
        {!!inside && <Text variant="headline">{inside}</Text>}
        <Rows>
          {pack.courses.map((c) => (
            <Row key={c.id} icon="book-outline" title={c.code ?? c.title} hint={c.files ? `${c.files} ${c.files === 1 ? 'file' : 'files'}` : canAdd ? 'Add files' : 'No files yet'} onPress={() => setCourseId(c.id)} />
          ))}
          <FileRows all={all} pack={pack} files={loose} canRemove={looksAfter} />
          <OnTheWay pack={pack} />
        </Rows>
        {canAdd && <AddFile all={all} pack={pack} />}
        {canAdd && <Row icon="add-circle-outline" title="Courses" hint="Add or remove" onPress={() => setChoosing(true)} />}
        {looksAfter && <Row icon="people-outline" title="People" hint="Let someone else add things too" onPress={() => router.push({ pathname: '/class/people', params: { id: pack.id } } as unknown as Href)} />}
        <Row icon="ellipsis-horizontal" title="More" hint={pack.is_owner ? 'Rename, turn the link off, delete' : 'Report, block, leave'} onPress={() => setSheet('more')} />
      </Layer>

      <BottomSheet visible={sheet === 'more'} onDismiss={() => setSheet(null)} title={pack.name}>
        <Rows>
          {pack.is_owner ? (
            <>
              <Row icon="create-outline" title="Rename" onPress={() => { setName(pack.name); setSheet('rename'); }} />
              {pack.status === 'approved' && (
                <Row
                  icon="link-outline"
                  title={pack.link_off ? 'Turn the link on' : 'Turn the link off'}
                  hint={pack.link_off ? 'The same link works again' : 'Nobody new can add it. People already in it stay.'}
                  onPress={from(() => all.act('link', () => changeBubble(pack.id, { link_off: !pack.link_off })))}
                />
              )}
              <Row
                icon="trash-outline"
                title="Delete this bubble"
                onPress={from(() => sure('Delete this bubble?', 'The link stops and its files close for everyone. Courses people added stay theirs.', 'Delete', () => gone('delete', () => deleteBubble(pack.id))))}
              />
            </>
          ) : (
            <>
              <Row icon="flag-outline" title="Report this bubble" onPress={() => setSheet('report')} />
              {!!pack.owner_id && (
                <Row
                  icon="ban-outline"
                  title={`Block ${pack.owner}`}
                  onPress={from(() => sure(`Block ${pack.owner}?`, 'You won’t see their bubbles or anything new from them. They aren’t told.', 'Block', () => gone('block', () => contactAction(pack.owner_id!, 'block'))))}
                />
              )}
              <Row icon="exit-outline" title="Leave" onPress={from(() => sure('Leave this bubble?', 'You keep your courses and timetable. New files and changes stop.', 'Leave', () => gone('leave', () => leaveClass(pack.id))))} />
            </>
          )}
        </Rows>
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'rename'}
        onDismiss={() => setSheet(null)}
        title="Rename"
        primary={{ label: 'Save', disabled: !name.trim(), onPress: from(() => all.act('rename', () => changeBubble(pack.id, { name: name.trim() }))) }}
      >
        <TextField label="Name" value={name} onChangeText={setName} maxLength={80} />
      </BottomSheet>
      <ReportSheet visible={sheet === 'report'} title="Report this bubble" onClose={() => setSheet(null)} send={(why) => reportBubble(pack.code, why)} />
    </>
  );
}

function Files({ all, pack, course, canAdd, onLeave }: { all: Bubbles; pack: ClassPack; course: Course; canAdd: boolean; onLeave: () => void }) {
  const files = pack.files.filter((f) => f.pack_course_id === course.id);
  const remove = () => all.act('course', () => removeClassCourse(pack.id, course.id)).then((ok) => ok && onLeave());
  return (
    <Layer leave="back" onLeave={onLeave} title={course.code ?? course.title}>
      {!!course.code && course.title !== course.code && <Text color="text-muted">{course.title}</Text>}
      {!files.length && <Text color="text-muted">{canAdd ? 'Add notes or slides. Everyone in the bubble can open them.' : 'No files here yet. Your phone tells you when one comes.'}</Text>}
      <Rows>
        <FileRows all={all} pack={pack} files={files} canRemove={canAdd} />
        <OnTheWay pack={pack} course={course} />
      </Rows>
      {canAdd && <AddFile all={all} pack={pack} course={course} />}
      {canAdd && (
        <TextLink
          tone="danger"
          label="Remove this course"
          onPress={() => askFirst('Remove this course?', 'It leaves the bubble. Changes people made themselves stay.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: remove }])}
        />
      )}
    </Layer>
  );
}

function FileRows({ all, pack, files, canRemove }: { all: Bubbles; pack: ClassPack; files: PackFile[]; canRemove: boolean }) {
  const [open, setOpen] = useState<PackFile | null>(null);
  const [reporting, setReporting] = useState<PackFile | null>(null);
  const take = () => {
    const f = open!;
    setOpen(null);
    return f;
  };
  return (
    <>
      {files.map((f) => (
        <Row key={f.id} icon="document-text-outline" title={f.title} onPress={() => setOpen(f)} />
      ))}
      <BottomSheet
        visible={!!open}
        onDismiss={() => setOpen(null)}
        title={open?.title ?? ''}
        primary={{ label: all.isOnline ? 'Open' : 'Open when online', disabled: !all.isOnline, onPress: () => { const f = take(); all.act('open', async () => Linking.openURL(await sharedFileUrl(f.material_id))); } }}
      >
        <Rows>
          {canRemove && <Row icon="trash-outline" title="Remove from the bubble" onPress={() => { const f = take(); all.act('file', () => removeClassFile(pack.id, f.id)); }} />}
          {!open?.mine && <Row icon="flag-outline" title="Report this file" onPress={() => setReporting(take())} />}
        </Rows>
      </BottomSheet>
      <ReportSheet visible={!!reporting} title="Report this file" onClose={() => setReporting(null)} send={(why) => reportClassFile(pack.id, reporting!.id, why)} />
    </>
  );
}

/** A new file from the phone, or one already in Zuri. Past questions belong in Zuri's question bank, not here. */
function AddFile({ all, pack, course }: { all: Bubbles; pack: ClassPack; course?: Course }) {
  const { state } = useAcademic();
  const { materials } = useMaterials();
  const send = useSendFile();
  const [adding, setAdding] = useState(false);
  const here = new Set(pack.files.filter((f) => f.pack_course_id === (course?.id ?? null)).map((f) => f.material_id));
  const local = course && state.courses.find((c) => c.serverId && c.serverId === course.my_course_id);
  const mine = materials
    .filter((m) => m.serverId && m.uploaded && !m.sendTo && !here.has(m.serverId) && m.category !== 'past-questions')
    .sort((a, b) => (local ? Number(b.courseId === local.id) - Number(a.courseId === local.id) : 0));
  return (
    <>
      <Row icon="document-attach-outline" title="Add a file" hint="Notes or slides from your phone" onPress={() => send.pick(pack, course)} />
      {mine.length > 0 && <Row icon="folder-open-outline" title="Add from your Zuri files" hint={all.busy === 'file' ? 'Adding…' : undefined} onPress={() => setAdding(true)} />}
      <BottomSheet visible={adding} onDismiss={() => setAdding(false)} title="Your Zuri files">
        <Rows>
          {mine.slice(0, 20).map((m) => (
            <Row
              key={m.id}
              icon="document-text-outline"
              title={m.analysis?.title ?? m.name}
              hint={m.courseCode}
              onPress={() => {
                setAdding(false);
                all.act('file', () => addClassFile(pack.id, { ...(course && { pack_course_id: course.id }), material_id: m.serverId! }));
              }}
            />
          ))}
        </Rows>
      </BottomSheet>
      {send.sheet}
    </>
  );
}

/** Files on their way in: still uploading, waiting for a connection, or refused. */
function OnTheWay({ pack, course }: { pack: ClassPack; course?: Course }) {
  const { materials, retryMaterial, updateMaterial } = useMaterials();
  const { isOnline } = useNetwork();
  const coming = materials.flatMap((m) => (m.sendTo ?? []).filter((s) => s.pack === pack.id && s.course === course?.id).map((s) => ({ m, s })));
  return (
    <>
      {coming.map(({ m, s }) => {
        const stuck = m.status === 'failed' && !m.uploaded;
        const title = s.title ?? m.name;
        const drop = () => updateMaterial(m.id, { sendTo: m.sendTo?.filter((x) => x !== s) });
        return (
          <Row
            key={`${m.id}${s.course ?? ''}`}
            icon={s.error || stuck ? 'alert-circle-outline' : 'cloud-upload-outline'}
            title={title}
            hintTone={s.error || stuck ? 'danger' : undefined}
            hint={s.error ?? (stuck ? 'It didn’t upload. Tap to try again.' : !isOnline || m.status === 'waiting' ? 'Goes by itself when you’re back online' : m.status === 'uploading' && m.progress ? `Uploading ${Math.round(m.progress * 100)}%` : 'Sending…')}
            onPress={
              s.error
                ? () => askFirst(title, s.error!, [{ text: 'Keep', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: drop }])
                : stuck
                  ? () => retryMaterial(m.id)
                  : undefined
            }
          />
        );
      })}
    </>
  );
}
