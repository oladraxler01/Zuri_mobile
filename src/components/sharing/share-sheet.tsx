import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Row, Rows, TextLink } from '@/components/layers';
import { BottomSheet, Chip, haptics, Text, TextField, makeStyles, useTheme } from '@/theme';
import { useNetwork } from '@/context/network-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { listGroups } from '@/services/groups-api';
import { addClassFile, isPastPaper, myClasses } from '@/services/class-pack-api';
import { listContacts, personLabel } from '@/services/people-api';
import type { IoniconName, Lecture } from '@/types/lecture';
import type { Material } from '@/types/material';
import { joinedSegments, KIND_ICON, KIND_LABEL, payloadTooLarge, share, type ShareBody, type ShareKind, type TranscriptPayload } from '@/services/sharing-api';
import { canSendWithOtherApp, sendWithOtherApp } from '@/services/share-outside';
import { loadJSON, saveJSON } from '@/utils/storage';
import { lectureTitle } from '@/components/lecture/lecture-card';
import { useSchoolWords } from '@/context/school-words-context';
import { capital, reword, type SchoolWords } from '@/utils/school-words';

type Source = { type: 'lecture'; lecture: Lecture } | { type: 'material'; material: Material };
type Target = { kind: 'bubble' | 'course' | 'contact'; id: string; label: string };
type Option = {
  kind: ShareKind;
  build: () => Omit<ShareBody, 'title' | 'note' | 'course_id' | 'contact_id'>;
};

/** What a lecture or file can be shared as. Lectures go inline (the phone holds them); files by reference. */
export function shareOptions(src: Source): Option[] {
  if (src.type === 'material') {
    const m = src.material;
    return m.serverId && m.uploaded !== false
      ? [
          {
            kind: 'file',
            build: () => ({
              kind: 'file',
              ref_type: 'material',
              ref_id: m.serverId,
            }),
          },
        ]
      : [];
  }
  const a = src.lecture.analysis;
  const b = src.lecture.backup;
  const out: Option[] = [];
  // The audio itself is shared from Zuri's copy, so it has to be there (and not yet expired).
  if (b?.state === 'synced' && b.id && (!b.until || new Date(b.until).getTime() > Date.now()))
    out.push({ kind: 'recording', build: () => ({ kind: 'recording', ref_type: 'recording', ref_id: b.id }) });
  if (!a) return out;
  if (a.notes?.length)
    out.push({
      kind: 'notes',
      build: () => ({
        kind: 'notes',
        ref_type: 'inline',
        payload: { sections: a.notes },
      }),
    });
  if (a.flashcards?.length)
    out.push({
      kind: 'flashcards',
      build: () => ({
        kind: 'flashcards',
        ref_type: 'inline',
        payload: { cards: a.flashcards },
      }),
    });
  if (a.questions?.length)
    out.push({
      kind: 'quiz',
      build: () => ({
        kind: 'quiz',
        ref_type: 'inline',
        payload: { questions: a.questions.map(({ id: _id, ...q }) => q) },
      }),
    });
  if (a.transcript?.length)
    out.push({
      kind: 'transcript',
      build: () => ({
        kind: 'transcript',
        ref_type: 'inline',
        payload: {
          segments: a.transcript.map((s) => ({ start: s.start, text: s.text })),
        },
      }),
    });
  return out;
}

function sourceTitle(src: Source, words: SchoolWords): string {
  return src.type === 'lecture'
    ? `${src.lecture.courseCode}: ${(src.lecture.analysis?.title && lectureTitle(src.lecture, words)) || src.lecture.courseTitle || capital(words.lecture)}`
    : src.material.analysis?.title || src.material.name;
}

/** The people and courses you can send to, kept so the list is there at once and offline. */
const TARGETS_KEY = 'zuri.people.share-targets.v1';

async function loadTargets(): Promise<Target[]> {
  const [groups, contacts, bubbles] = await Promise.all([listGroups(), listContacts(), myClasses().then((r) => r.packs ?? [], () => [])]);
  return [
    ...bubbles.filter((b) => b.role === 'rep' && b.status === 'approved').map((b) => ({ kind: 'bubble' as const, id: b.id, label: b.name })),
    ...groups.filter((g) => g.my_status === 'active').map((g) => ({ kind: 'course' as const, id: g.id, label: g.code })),
    ...contacts.filter((c) => c.status === 'accepted').map((c) => ({ kind: 'contact' as const, id: c.user_id, label: personLabel(c) })),
  ];
}

const targetKey = (t: Target) => `${t.kind}:${t.id}`;
const names = (list: Target[]) => (list.length > 2 ? `${list[0].label} and ${list.length - 1} others` : list.map((t) => t.label).join(' and '));

/**
 * Share a lecture's recording, notes, flashcards, quiz or transcript, or an uploaded file: to courses and
 * contacts on Zuri (several at once), or with any other app on the phone. Without a source it first lists yours.
 * Offline, what's sent on Zuri waits on the phone and goes out later.
 */
export function ShareSheet({
  visible,
  onDismiss,
  source,
  courseId,
  courseName,
  onShared,
}: {
  visible: boolean;
  onDismiss: () => void;
  source?: Source;
  /** Fixed target course (sharing from a course's feed). */
  courseId?: string;
  courseName?: string;
  onShared?: (queued: boolean) => void;
}) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const { isOnline } = useNetwork();
  const { lectures } = useLectures();
  const words = useSchoolWords();
  const { materials, updateMaterial } = useMaterials();
  const [picked, setPicked] = useState<Source | undefined>(source);
  const [kind, setKind] = useState<ShareKind | null>(null);
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [noList, setNoList] = useState(false);
  const [chosen, setChosen] = useState<Target[]>([]);
  const [find, setFind] = useState('');
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ to: Target[]; queued: boolean } | null>(null);

  // Only when the sheet opens: going offline half-way must not wipe what was filled in.
  useEffect(() => {
    if (!visible) return;
    setPicked(source);
    setKind(null);
    setNote('');
    setFind('');
    setConsent(false);
    setError('');
    setDone(null);
    setChosen(courseId ? [{ kind: 'course', id: courseId, label: courseName ?? '' }] : []);
  }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = useCallback(async () => {
    setNoList(false);
    const saved = await loadJSON<Target[]>(TARGETS_KEY);
    if (saved) setTargets((now) => now ?? saved);
    if (!isOnline) return;
    try {
      const fresh = await loadTargets();
      setTargets(fresh);
      saveJSON(TARGETS_KEY, fresh);
    } catch {
      if (!saved) setNoList(true);
    }
  }, [isOnline]);
  useEffect(() => {
    if (visible && !courseId) refresh();
  }, [visible, courseId, refresh]);

  const sources = useMemo<Source[]>(
    () => [
      ...lectures
        .filter((l) => shareOptions({ type: 'lecture', lecture: l }).length > 0)
        .slice(0, 12)
        .map((lecture) => ({ type: 'lecture' as const, lecture })),
      ...materials
        .filter((m) => m.serverId && m.uploaded !== false)
        .slice(0, 12)
        .map((material) => ({ type: 'material' as const, material })),
    ],
    [lectures, materials],
  );

  const options = picked ? shareOptions(picked) : [];
  useEffect(() => {
    if (options.length === 1) setKind(options[0].kind);
  }, [options.length, picked]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (k: ShareKind) => {
    setKind(k);
    setError('');
  };
  const toggle = (t: Target) => {
    setError('');
    setChosen((now) => (now.some((x) => targetKey(x) === targetKey(t)) ? now.filter((x) => targetKey(x) !== targetKey(t)) : [...now, t]));
  };

  const send = async () => {
    const opt = options.find((o) => o.kind === kind);
    if (busy || !picked || !kind || !chosen.length || !opt) return;
    const built = opt.build();
    if (kind === 'transcript' && payloadTooLarge(built.payload)) built.payload = { segments: joinedSegments((built.payload as TranscriptPayload).segments) };
    if (built.payload && payloadTooLarge(built.payload)) {
      setError('This is too long to send on Zuri. Send it with another app instead.');
      return;
    }
    setBusy(true);
    setError('');
    const sent: Target[] = [];
    const failed: { to: Target; why: string }[] = [];
    let queued = false;
    for (const to of chosen) {
      try {
        if (to.kind === 'bubble') {
          const m = (picked as Extract<Source, { type: 'material' }>).material;
          const title = sourceTitle(picked, words).slice(0, 300);
          // Offline it waits with the file, like one sent from the bubble itself.
          if (isOnline) await addClassFile(to.id, { material_id: m.serverId!, title });
          else updateMaterial(m.id, { sendTo: [...(m.sendTo ?? []).filter((s) => s.pack !== to.id), ...chosen.filter((c) => c.kind === 'bubble' && (c === to || sent.includes(c))).map((c) => ({ pack: c.id, title }))] });
          queued ||= !isOnline;
          sent.push(to);
          continue;
        }
        const item = await share(
          {
            ...built,
            ...(kind === 'recording' ? { consent: true } : {}),
            title: `${sourceTitle(picked, words)}${kind === 'file' ? '' : ` · ${KIND_LABEL[kind]}`}`.slice(0, 300),
            note: note.trim() || undefined,
            ...(to.kind === 'course' ? { course_id: to.id } : { contact_id: to.id }),
          },
          isOnline,
        );
        queued ||= item === null;
        sent.push(to);
      } catch (e) {
        failed.push({ to, why: e instanceof Error ? e.message : 'Couldn’t share this.' });
      }
    }
    setBusy(false);
    if (sent.length) {
      onShared?.(queued);
    }
    if (failed.length) {
      // Only the ones that didn't go stay ticked, so trying again never sends twice.
      setChosen(failed.map((f) => f.to));
      setError(sent.length ? `Sent to ${names(sent)}, but not to ${names(failed.map((f) => f.to))}: ${failed[0].why}` : failed[0].why);
      return;
    }
    haptics.success();
    setDone({ to: sent, queued });
  };

  const otherApp = async () => {
    if (!picked || !kind || busy) return;
    setError('');
    try {
      await sendWithOtherApp(picked, kind, sourceTitle(picked, words));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t open. Please try again.');
    }
  };

  const allowed = !!kind && (kind !== 'recording' || consent);
  const search = find.trim().toLowerCase();
  // Bubbles hold files, and never past questions.
  const bubbleable = picked?.type === 'material' && picked.material.category !== 'past-questions' && !isPastPaper(sourceTitle(picked, words));
  const open = (targets ?? []).filter((t) => t.kind !== 'bubble' || bubbleable);
  const shown = open.filter((t) => !search || t.label.toLowerCase().includes(search));
  const tick = (on: boolean, round: boolean) => (
    <Ionicons name={on ? (round ? 'checkmark-circle' : 'checkbox') : round ? 'ellipse-outline' : 'square-outline'} size={size['icon-lg']} color={on ? colors.primary : colors['text-subtle']} />
  );

  if (done) {
    const to = names(done.to.filter((t) => t.label)) || `your ${words.course}`;
    return (
      <BottomSheet visible={visible} onDismiss={onDismiss} title={done.queued ? 'Ready to go' : 'Sent'} primary={{ label: 'Done', onPress: onDismiss }}>
        <View style={styles.done} accessibilityLiveRegion="polite">
          <Ionicons name={done.queued ? 'time-outline' : 'checkmark-circle'} size={48} color={colors.primary} />
          <Text style={styles.center}>{done.queued ? `It goes to ${to} by itself when you’re back online.` : `Shared with ${to}.`}</Text>
        </View>
      </BottomSheet>
    );
  }

  return (
    <BottomSheet
      visible={visible}
      onDismiss={onDismiss}
      title="Share"
      primary={
        picked && options.length
          ? {
              label: `${isOnline ? 'Send' : 'Send when online'}${chosen.length > 1 ? ` to ${chosen.length}` : ''}`,
              onPress: send,
              loading: busy,
              disabled: !allowed || !chosen.length,
            }
          : undefined
      }
      secondary={picked && !source ? { label: 'Back', variant: 'secondary', onPress: () => setPicked(undefined) } : undefined}
    >
      <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false} contentContainerStyle={styles.stack} keyboardShouldPersistTaps="handled">
        {!picked ? (
          sources.length ? (
            <Rows>
              {sources.map((s) => (
                <Row
                  key={s.type === 'lecture' ? s.lecture.id : s.material.id}
                  icon={s.type === 'lecture' ? 'mic-outline' : 'document-attach-outline'}
                  title={sourceTitle(s, words)}
                  onPress={() => setPicked(s)}
                />
              ))}
            </Rows>
          ) : (
            <Text color="text-muted">{`Record a ${words.lecture} or upload a file first. Then you can share it here.`}</Text>
          )
        ) : (
          <>
            <Text variant="headline">{sourceTitle(picked, words)}</Text>
            {options.length === 0 ? (
              <Text color="text-muted">Nothing to share from this yet. Wait for Zuri to finish its notes, or for the file to upload.</Text>
            ) : (
              <>
                {options.length > 1 && (
                  <View style={styles.chips} accessibilityRole="radiogroup">
                    {options.map((o) => (
                      <Chip key={o.kind} icon={KIND_ICON[o.kind] as IoniconName} label={KIND_LABEL[o.kind]} role="radio" selected={kind === o.kind} onPress={() => change(o.kind)} />
                    ))}
                  </View>
                )}
                {picked.type === 'lecture' && !options.some((o) => o.kind === 'recording') && (picked.lecture.audioUri || picked.lecture.extraAudioUris?.length) ? (
                  <Text variant="footnote" color="text-muted">
                    The recording can be shared once it has uploaded.
                  </Text>
                ) : null}

                {kind === 'recording' && (
                  <Pressable
                    onPress={() => setConsent((v) => !v)}
                    style={styles.line}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: consent }}
                    accessibilityLabel="The people recorded agreed to this being shared"
                  >
                    {tick(consent, false)}
                    <Text variant="footnote" style={styles.grow}>
                      The people recorded, including the {words.teacher}, agreed to this being shared.
                    </Text>
                  </Pressable>
                )}

                {!courseId && (
                  <View>
                    <Text variant="footnote" color="text-muted">
                      Send to
                    </Text>
                    {(targets?.length ?? 0) > 7 && <TextField label="Find a person or course" value={find} onChangeText={setFind} autoCorrect={false} />}
                    {targets === null ? (
                      noList ? (
                        <>
                          <Text color="danger">{`Your ${words.courses} and contacts didn’t load.`}</Text>
                          <TextLink label="Try again" onPress={refresh} />
                        </>
                      ) : (
                        <Text color="text-muted">{isOnline ? 'Loading…' : `Your ${words.courses} and contacts show here once you’ve been online.`}</Text>
                      )
                    ) : open.length === 0 ? (
                      <Text color="text-muted">{`Nobody on Zuri yet. Join a ${words.course} or add a contact, or use another app.`}</Text>
                    ) : shown.length === 0 ? (
                      <Text color="text-muted">No match.</Text>
                    ) : (
                      shown.map((t) => {
                        const on = chosen.some((x) => targetKey(x) === targetKey(t));
                        return (
                          <Pressable
                            key={targetKey(t)}
                            onPress={() => toggle(t)}
                            style={({ pressed }) => [styles.line, pressed && styles.pressed]}
                            accessibilityRole="checkbox"
                            accessibilityState={{ checked: on }}
                            accessibilityLabel={t.label}
                          >
                            <Ionicons name={t.kind === 'bubble' ? 'color-filter-outline' : t.kind === 'course' ? 'school-outline' : 'person-outline'} size={size['icon-lg']} color={colors.text} />
                            <Text style={styles.grow}>{t.label}</Text>
                            {tick(on, true)}
                          </Pressable>
                        );
                      })
                    )}
                  </View>
                )}

                <TextField label="Add a note (optional)" value={note} onChangeText={setNote} maxLength={2000} placeholder="e.g. For Thursday’s test" />
                {!!error && (
                  <Text variant="footnote" color="danger" accessibilityLiveRegion="polite">
                    {reword(error, words)}
                  </Text>
                )}
                {!courseId && allowed && canSendWithOtherApp(picked, kind) && <Row icon="share-outline" title="Send with another app" hint="WhatsApp, email and more" onPress={otherApp} />}
              </>
            )}
          </>
        )}
      </ScrollView>
    </BottomSheet>
  );
}

export type { Source as ShareSource };

const useStyles = makeStyles(({ space }) => ({
  scroll: { maxHeight: 460 },
  stack: { gap: space[3] },
  line: { flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 52 },
  grow: { flex: 1 },
  pressed: { opacity: 0.7 },
  done: { alignItems: 'center', gap: space[3], paddingVertical: space[4] },
  center: { textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
}));
