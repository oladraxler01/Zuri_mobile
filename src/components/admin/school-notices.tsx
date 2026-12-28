import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import { askFirst } from '@/services/ask-first';
import { useInstitution } from '@/context/institution-context';
import { Panel, ListRow, Divider } from '@/components/dashboard';
import { Chip } from '@/components/ui/chip';
import { EmptyState, ErrorState } from '@/components/states/state-view';
import { getSchoolNotices, sendSchoolNotice, type NoticeAudience, type SchoolNoticeDTO } from '@/services/school-api';
import { formatLectureDate } from '@/utils/time';
import { useSchoolWords } from '@/context/school-words-context';
import { reword } from '@/utils/school-words';
import { makeStyles, useTheme } from '@/theme';

const AUDIENCES: { key: NoticeAudience; label: string }[] = [
  { key: 'students', label: 'Students' },
  { key: 'staff', label: 'Staff' },
  { key: 'parents', label: 'Parents' },
  { key: 'everyone', label: 'Everyone' },
];

/** Send a notice to the school, and see what was sent (server-backed). */
export function SchoolNotices() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { institutionId, can, overview } = useInstitution();
  // A dean or head of department writes to their own people, and never to parents.
  const ownPart = overview?.whole_school === false;
  const audiences = AUDIENCES.filter((a) => a.key !== 'parents' || (!!overview && !ownPart));
  const [list, setList] = useState<SchoolNoticeDTO[] | null>(null);
  const [error, setError] = useState('');
  const [audience, setAudience] = useState<NoticeAudience>('students');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(() => {
    if (!institutionId) return;
    setError('');
    getSchoolNotices(institutionId)
      .then(setList)
      .catch((e) => setError(e?.message || 'Could not load notices.'));
  }, [institutionId]);
  useEffect(load, [load]);

  const send = async () => {
    if (!institutionId || !title.trim() || !body.trim()) return;
    setSending(true);
    try {
      const n = await sendSchoolNotice(institutionId, { audience, title: title.trim(), body: body.trim() });
      setList((l) => [n, ...(l ?? [])]);
      setTitle('');
      setBody('');
      askFirst('Notice sent', `Sent to ${n.recipients} ${n.recipients === 1 ? 'person' : 'people'}.`);
    } catch (e: any) {
      askFirst('Not sent', reword(e?.message || 'Please try again.', words));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      {can('notices.send') && (
      <Panel title="New notice" subtitle={ownPart ? 'Goes to the students and staff of your part of the school' : 'Sent as a notification to everyone in the group'}>
        <View style={styles.chips}>
          {audiences.map((a) => (
            <Chip key={a.key} label={a.label} on={audience === a.key} onPress={() => setAudience(a.key)} />
          ))}
        </View>
        <TextInput style={styles.input} value={title} onChangeText={setTitle} placeholder="Title" placeholderTextColor={colors['text-subtle']} maxLength={200} />
        <TextInput style={[styles.input, styles.body]} value={body} onChangeText={setBody} placeholder="Message" placeholderTextColor={colors['text-subtle']} multiline maxLength={5000} />
        <Pressable style={[styles.primary, (!title.trim() || !body.trim() || sending) && { opacity: 0.4 }]} disabled={!title.trim() || !body.trim() || sending} onPress={send}>
          <Text style={styles.primaryText}>{sending ? 'Sending…' : 'Send notice'}</Text>
        </Pressable>
      </Panel>
      )}

      <Panel title="Sent notices">
        {error ? (
          <ErrorState compact message={reword(error, words)} onRetry={load} />
        ) : !list ? (
          <ActivityIndicator color={colors.text} />
        ) : list.length ? (
          list.map((n, i) => (
            <View key={n.id}>
              {i > 0 && <Divider />}
              <ListRow
                icon="megaphone-outline"
                title={n.title}
                subtitle={`To ${n.audience} · ${n.recipients} ${n.recipients === 1 ? 'person' : 'people'}${n.created_at ? ` · ${formatLectureDate(n.created_at)}` : ''}`}
              />
            </View>
          ))
        ) : (
          <EmptyState compact icon="megaphone-outline" title="No notices yet" />
        )}
      </Panel>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  chips: { flexDirection: 'row', gap: t.space[2], marginBottom: t.space[3] },
  input: { ...t.type.footnote, borderWidth: 1, borderColor: t.colors.border, borderRadius: t.radius.md, paddingHorizontal: t.space[3], paddingVertical: t.space[3], color: t.colors.text, marginBottom: t.space[2] },
  body: { minHeight: 100, textAlignVertical: 'top' },
  primary: { backgroundColor: t.colors.primary, borderRadius: t.radius.md, paddingVertical: t.space[3], alignItems: 'center' },
  primaryText: { ...t.type.subhead, color: t.colors['on-primary'] },
}));
