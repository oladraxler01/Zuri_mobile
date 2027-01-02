import React, { useEffect, useState } from 'react';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import type { useClassPacks } from '@/hooks/use-class-packs';
import { addMyCourses, addTypedCourse, removeClassCourse, type ClassPack } from '@/services/class-pack-api';
import { BottomSheet, Text, TextField } from '@/theme';

const same = (code?: string | null) => (code ?? '').replace(/[^a-z0-9]/gi, '').toUpperCase();

/** What's in the bubble, one tap each: nothing goes in unless it's added. Every tap is saved; the link stays the same. */
export function BubbleCourses({ all, pack, onLeave }: { all: ReturnType<typeof useClassPacks>; pack: ClassPack; onLeave: () => void }) {
  const { state, syncFromServer } = useAcademic();
  const [typing, setTyping] = useState(false);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');

  const unsaved = state.courses.some((c) => !c.serverId);
  useEffect(() => {
    if (unsaved) syncFromServer().catch(() => {}); // a course added on this phone reaches Zuri first
  }, [unsaved, syncFromServer]);

  const inBubble = (c: (typeof state.courses)[number]) => pack.courses.find((p) => (c.serverId && p.my_course_id === c.serverId) || (!!same(p.code) && same(p.code) === same(c.code)));
  const mine = state.courses.map((c) => ({ key: c.id, code: c.code, title: c.title, serverId: c.serverId, there: inBubble(c) }));
  const taken = new Set(mine.flatMap((m) => (m.there ? [m.there.id] : [])));
  const others = pack.courses.filter((p) => !taken.has(p.id));
  const timed = mine.flatMap((m) => (m.there && m.serverId ? [m.serverId] : []));

  const row = (key: string, name: string, hint: string, there: string | undefined, serverId?: string) => {
    const saving = all.busy === key;
    const ready = all.isOnline && !all.busy && !!(there || serverId);
    const word = saving ? 'Saving…' : there ? 'Remove' : 'Add';
    return (
      <Row
        key={key}
        icon={there ? 'checkmark-circle' : 'ellipse-outline'}
        title={name}
        hint={!there && !serverId ? 'Still saving to Zuri' : hint}
        trailing={<Text variant="subhead" color={there ? 'text-muted' : 'accent-text'}>{word}</Text>}
        accessibilityLabel={`${word} ${name}`}
        onPress={ready ? () => all.act(key, () => (there ? removeClassCourse(pack.id, there) : addMyCourses(pack.id, [serverId!]))) : undefined}
      />
    );
  };
  const addTyped = () => {
    setTyping(false);
    all.act('typed', () => addTypedCourse(pack.id, { code: code.trim(), title: title.trim() })).then((ok) => {
      if (!ok) return;
      setCode('');
      setTitle('');
    });
  };

  return (
    <>
      <Layer leave="back" onLeave={onLeave} title="Courses">
        <Text color="text-muted">{all.isOnline ? 'Only the ones you add are in the bubble. Class times come along.' : 'You’re offline. Changing courses needs a connection.'}</Text>
        <Rows>
          {mine.map((m) => row(m.key, m.code || m.title, m.title !== m.code ? m.title : '', m.there?.id, m.serverId))}
          {others.map((p) => row(p.id, p.code ?? p.title, p.code && p.title !== p.code ? p.title : '', p.id))}
        </Rows>
        <Row icon="add" title="Type another course" hint={all.busy === 'typed' ? 'Adding…' : 'One that isn’t in your list'} onPress={all.isOnline ? () => setTyping(true) : undefined} />
        {timed.length > 0 && <TextLink label={all.busy === 'times' ? 'Updating…' : 'Send my latest class times'} onPress={() => all.act('times', () => addMyCourses(pack.id, timed))} />}
      </Layer>
      <BottomSheet visible={typing} onDismiss={() => setTyping(false)} title="Add a course" primary={{ label: 'Add course', onPress: addTyped, disabled: !code.trim() && !title.trim() }}>
        <TextField label="Code" value={code} onChangeText={setCode} placeholder="GST 101" autoCapitalize="characters" maxLength={40} />
        <TextField label="Name" value={title} onChangeText={setTitle} placeholder="Use of English" autoCapitalize="words" maxLength={200} />
      </BottomSheet>
    </>
  );
}
