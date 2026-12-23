import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheet, Chip, Text, TextField, makeStyles, useTheme } from '@/theme';
import { useNetwork } from '@/context/network-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { listGroups } from '@/services/groups-api';
import { listContacts, personLabel } from '@/services/people-api';
import type { Lecture } from '@/types/lecture';
import type { Material } from '@/types/material';
import { KIND_LABEL, payloadTooLarge, share, type ShareBody, type ShareKind } from '@/services/sharing-api';
import { lectureTitle } from '@/components/lecture/lecture-card';
import { useSchoolWords } from '@/context/school-words-context';
import { capital, reword, type SchoolWords } from '@/utils/school-words';

type Source = { type: 'lecture'; lecture: Lecture } | { type: 'material'; material: Material };
type Target = { kind: 'course' | 'contact'; id: string; label: string };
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

/**
 * Share a lecture's recording, notes, flashcards, quiz or transcript, or an uploaded file,
 * with a course group or a contact. Without a source it first lists yours.
 * Offline, the share waits on the phone and is sent later.
 */
export function ShareSheet({
  visible,
  onDismiss,
  source,
  courseId,
  onShared,
}: {
  visible: boolean;
  onDismiss: () => void;
  source?: Source;
  /** Fixed target course (sharing from a course's feed). */
  courseId?: string;
  onShared?: (queued: boolean) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { isOnline } = useNetwork();
  const { lectures } = useLectures();
  const words = useSchoolWords();
  const { materials } = useMaterials();
  const [picked, setPicked] = useState<Source | undefined>(source);
  const [kind, setKind] = useState<ShareKind | null>(null);
  const [targets, setTargets] = useState<Target[] | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [note, setNote] = useState('');
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setPicked(source);
    setKind(null);
    setNote('');
    setConsent(false);
    setError('');
    setTarget(courseId ? { kind: 'course', id: courseId, label: '' } : null);
    if (courseId || !isOnline) {
      setTargets([]);
      return;
    }
    setTargets(null);
    Promise.all([listGroups(), listContacts()])
      .then(([gs, cs]) => {
        setTargets([
          ...gs.filter((g) => g.my_status === 'active').map((g) => ({ kind: 'course' as const, id: g.id, label: g.code })),
          ...cs
            .filter((c) => c.status === 'accepted')
            .map((c) => ({
              kind: 'contact' as const,
              id: c.user_id,
              label: personLabel(c),
            })),
        ]);
      })
      .catch(() => setTargets([]));
  }, [visible, source, courseId, isOnline]);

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

  const send = async () => {
    if (!picked || !kind || !target) return;
    const opt = options.find((o) => o.kind === kind);
    if (!opt) return;
    const built = opt.build();
    if (built.payload && payloadTooLarge(built.payload)) {
      setError('This is too large to share inline. Share the file instead.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const body: ShareBody = {
        ...built,
        ...(kind === 'recording' ? { consent: true } : {}),
        title: `${sourceTitle(picked, words)}${kind === 'file' ? '' : ` · ${KIND_LABEL[kind]}`}`.slice(0, 300),
        note: note.trim() || undefined,
        ...(target.kind === 'course' ? { course_id: target.id } : { contact_id: target.id }),
      };
      const item = await share(body, isOnline);
      onShared?.(item === null);
      onDismiss();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t share this.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onDismiss={onDismiss}
      title="Share"
      primary={
        picked
          ? {
              label: isOnline ? 'Share' : 'Share when online',
              onPress: send,
              loading: busy,
              disabled: !kind || !target || (kind === 'recording' && !consent),
            }
          : undefined
      }
      secondary={
        picked && !source
          ? {
              label: 'Back',
              variant: 'secondary',
              onPress: () => setPicked(undefined),
            }
          : undefined
      }
    >
      <ScrollView style={styles.scroll} contentContainerStyle={styles.stack}>
        {!picked ? (
          sources.length ? (
            <>
              <Text variant="footnote" color="text-muted">
                Pick a {words.lecture} or file of yours.
              </Text>
              <View style={styles.chips}>
                {sources.map((s) => (
                  <Chip
                    key={s.type === 'lecture' ? s.lecture.id : s.material.id}
                    icon={s.type === 'lecture' ? 'mic-outline' : 'document-attach-outline'}
                    label={sourceTitle(s, words).slice(0, 48)}
                    onPress={() => setPicked(s)}
                  />
                ))}
              </View>
            </>
          ) : (
            <Text variant="footnote" color="text-muted">
              Record a {words.lecture} or upload a file first; then you can share its recording, notes, flashcards, quiz or the file itself.
            </Text>
          )
        ) : (
          <>
            <Text variant="subhead">{sourceTitle(picked, words)}</Text>
            {options.length === 0 ? (
              <Text variant="footnote" color="text-muted">
                Nothing to share from this yet. Wait for Zuri to finish its notes, or for the file to upload.
              </Text>
            ) : (
              <View style={styles.chips} accessibilityRole="radiogroup">
                {options.map((o) => (
                  <Chip key={o.kind} label={KIND_LABEL[o.kind]} role="radio" selected={kind === o.kind} onPress={() => setKind(o.kind)} />
                ))}
              </View>
            )}

            {picked.type === 'lecture' && !options.some((o) => o.kind === 'recording') && (picked.lecture.audioUri || picked.lecture.extraAudioUris?.length) ? (
              <Text variant="footnote" color="text-muted">
                The recording can be shared once it’s synced to Zuri.
              </Text>
            ) : null}

            {kind === 'recording' && (
              <Pressable
                onPress={() => setConsent((v) => !v)}
                style={styles.consent}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: consent }}
                accessibilityLabel="The people recorded agreed to this being shared"
              >
                <Ionicons name={consent ? 'checkbox' : 'square-outline'} size={22} color={colors.text} />
                <Text variant="footnote" style={styles.consentText}>
                  The people recorded, including the {words.teacher}, agreed to this being shared.
                </Text>
              </Pressable>
            )}

            {!courseId && (
              <>
                <Text variant="caption" color="text-subtle">
                  SEND TO
                </Text>
                {!isOnline ? (
                  <Text variant="footnote" color="text-muted">
                    You’re offline. Share from a {words.course}’s page to queue it until you’re back online.
                  </Text>
                ) : targets === null ? (
                  <Text variant="footnote" color="text-muted">
                    Loading your {words.courses} and contacts…
                  </Text>
                ) : targets.length === 0 ? (
                  <Text variant="footnote" color="text-muted">
                    Join a {words.course} or add a contact first.
                  </Text>
                ) : (
                  <View style={styles.chips} accessibilityRole="radiogroup">
                    {targets.map((t) => (
                      <Chip
                        key={`${t.kind}:${t.id}`}
                        icon={t.kind === 'course' ? 'school-outline' : 'person-outline'}
                        label={t.label}
                        role="radio"
                        selected={target?.id === t.id && target.kind === t.kind}
                        onPress={() => setTarget(t)}
                      />
                    ))}
                  </View>
                )}
              </>
            )}

            <TextField label="Add a note (optional)" value={note} onChangeText={setNote} maxLength={2000} placeholder="e.g. For Thursday’s test" />
            {!!error && (
              <Text variant="footnote" color="danger">
                {reword(error, words)}
              </Text>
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
  consent: { flexDirection: 'row', alignItems: 'center', gap: space[2], minHeight: 44 },
  consentText: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
}));
