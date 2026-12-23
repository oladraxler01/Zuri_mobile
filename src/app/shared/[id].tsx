import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { Button, Card, StateView, Text, TextField, BottomSheet, makeStyles, useTheme } from '@/theme';
import { ScreenShell } from '@/components/dashboard';
import { useNetwork } from '@/context/network-context';
import { requireAccessToken } from '@/services/api-client';
import { loadJSON, saveJSON } from '@/utils/storage';
import { personLabel } from '@/services/people-api';
import {
  KIND_LABEL,
  chunkUri,
  getShared,
  hideShared,
  removeShared,
  reportShared,
  sharedFileUrl,
  type AudioChunk,
  type FlashcardsPayload,
  type NotesPayload,
  type QuizPayload,
  type SharedContentDTO,
  type TranscriptPayload,
} from '@/services/sharing-api';
import { PersonSheet, type PersonTarget } from '@/components/sharing/person-sheet';
import { when } from '@/components/sharing/shared-item-row';
import { useSchoolWords } from '@/context/school-words-context';
import { reword } from '@/utils/school-words';

const cacheKey = (id: string) => `zuri.shared.${id}.v1`;

/** One shared item: what it is, who shared it, and its content. Kept on the phone to open offline. */
export default function SharedItemScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { isOnline } = useNetwork();
  const [item, setItem] = useState<SharedContentDTO | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const [person, setPerson] = useState<PersonTarget | null>(null);

  useEffect(() => {
    if (id) loadJSON<SharedContentDTO>(cacheKey(id)).then((c) => c && setItem((x) => x ?? c));
  }, [id]);

  const load = useCallback(async () => {
    if (!id || !isOnline) return;
    setError('');
    try {
      const it = await getShared(id);
      setItem(it);
      // Audio links expire; keep the rest for offline reading.
      saveJSON(cacheKey(id), it.lecture ? { ...it, lecture: { ...it.lecture, audio: { available: false, chunks: [] } } } : it);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t open this.');
    }
  }, [id, isOnline]);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    try {
      await fn();
      after?.();
    } catch (e) {
      Alert.alert('That didn’t work', e instanceof Error ? reword(e.message, words) : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const openFile = () =>
    item?.material_id &&
    run('file', async () => {
      await Linking.openURL(await sharedFileUrl(item.material_id!));
    });

  const confirmRemove = () =>
    Alert.alert('Remove this post?', 'It’ll be removed for everyone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => run('remove', () => removeShared(id), () => router.back()) },
    ]);

  const sendReport = () =>
    run(
      'report',
      () => reportShared(id, reason.trim()),
      () => {
        setReporting(false);
        setReason('');
        Alert.alert('Report sent', 'Thanks. Zuri will review it.');
      }
    );

  return (
    <ScreenShell back eyebrow={item ? KIND_LABEL[item.kind].toUpperCase() : 'SHARED'} title={item?.title ?? 'Shared'} edges={['top', 'bottom']}>
      {!isOnline && item && <StateView kind="offline" body="You’re offline. This is the copy saved on your phone." />}
      {!!error && !item && <StateView kind="error" body={reword(error, words)} actionLabel="Try again" onAction={load} />}
      {!item ? (
        !error && <ActivityIndicator color={colors.text} style={styles.loading} />
      ) : (
        <>
          <Text variant="footnote" color="text-muted">
            {[
              item.official ? `From your ${words.teacher} · Official` : `From ${item.mine ? 'you' : personLabel(item.from)}`,
              item.course ? item.course.code : item.to_contact ? 'Sent to you' : null,
              when(item.created_at),
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {!!item.note && <Text variant="callout">“{item.note}”</Text>}

          <ItemContent item={item} onOpenFile={openFile} opening={busy === 'file'} online={isOnline} />

          <View style={styles.actions}>
            {item.can_remove && isOnline && <Button label="Remove" variant="danger" onPress={confirmRemove} loading={busy === 'remove'} />}
            {!item.mine && isOnline && (
              <>
                <Button
                  label="Hide from my library"
                  variant="secondary"
                  onPress={() => run('hide', () => hideShared(id), () => router.back())}
                  loading={busy === 'hide'}
                />
                <Button label="Report this post" variant="text" icon="flag-outline" onPress={() => setReporting(true)} />
                <Button
                  label={`Report or block ${personLabel(item.from)}`}
                  variant="text"
                  onPress={() => setPerson({ person: item.from, lecturer: item.official })}
                />
              </>
            )}
          </View>
        </>
      )}

      <PersonSheet target={person} onClose={() => setPerson(null)} onChanged={() => router.back()} />

      <BottomSheet
        visible={reporting}
        onDismiss={() => setReporting(false)}
        title="Report this post"
        primary={{ label: 'Send report', onPress: sendReport, loading: busy === 'report', disabled: !reason.trim() }}
        secondary={{ label: 'Cancel', variant: 'secondary', onPress: () => setReporting(false) }}
      >
        <TextField label="What’s wrong?" value={reason} onChangeText={setReason} maxLength={500} placeholder={`e.g. Not ${words.course} material, or offensive`} multiline />
      </BottomSheet>
    </ScreenShell>
  );
}

function ItemContent({ item, onOpenFile, opening, online }: { item: SharedContentDTO; onOpenFile: () => void; opening: boolean; online: boolean }) {
  const words = useSchoolWords();
  const styles = useStyles();
  if (item.ref_type === 'material') {
    return (
      <Card eyebrow="FILE">
        <View style={styles.stack}>
          <Text variant="subhead">{item.title}</Text>
          <Button label={online ? 'Open file' : 'Open when online'} icon="open-outline" onPress={onOpenFile} loading={opening} disabled={!online} />
        </View>
      </Card>
    );
  }
  if (item.ref_type === 'lecture') {
    const l = item.lecture;
    if (!l) return <StateView kind="empty" icon="trash-outline" title="No longer available" body={`The person who shared this ${words.lecture} has deleted it.`} />;
    return (
      <View style={styles.stack}>
        {!!l.summary && (
          <Card eyebrow="SUMMARY">
            <Text variant="callout">{l.summary}</Text>
          </Card>
        )}
        {item.kind === 'recording' && l.audio.available && l.audio.chunks.length > 0 && <SharedAudio chunks={l.audio.chunks} />}
        {item.kind === 'recording' && !l.audio.chunks.length && (
          <Text variant="footnote" color="text-muted">
            {online ? 'No audio for this recording.' : 'The audio plays when you’re online.'}
          </Text>
        )}
        {item.kind !== 'notes' && !!l.segments?.length && <Transcript segments={l.segments.map((g) => ({ start: g.start_ms / 1000, text: g.text }))} />}
      </View>
    );
  }
  switch (item.kind) {
    case 'notes':
      return <Notes payload={item.payload as NotesPayload} />;
    case 'flashcards':
      return <Cards payload={item.payload as FlashcardsPayload} />;
    case 'quiz':
      return <Quiz payload={item.payload as QuizPayload} />;
    case 'transcript':
      return <Transcript segments={(item.payload as TranscriptPayload)?.segments ?? []} />;
    default:
      return null;
  }
}

function Notes({ payload }: { payload: NotesPayload }) {
  const styles = useStyles();
  return (
    <View style={styles.stack}>
      {(payload?.sections ?? []).map((s, i) => (
        <Card key={i} eyebrow={s.heading.toUpperCase()}>
          <View style={styles.list}>
            {s.points.map((p, j) => (
              <Text key={j} variant="callout">
                • {p}
              </Text>
            ))}
          </View>
        </Card>
      ))}
    </View>
  );
}

function Cards({ payload }: { payload: FlashcardsPayload }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [open, setOpen] = useState<Record<number, boolean>>({});
  const cards = payload?.cards ?? [];
  return (
    <View style={styles.stack}>
      <Text variant="footnote" color="text-muted">
        {cards.length} cards · tap one to see the answer
      </Text>
      {cards.map((c, i) => (
        <Pressable
          key={i}
          onPress={() => setOpen((o) => ({ ...o, [i]: !o[i] }))}
          accessibilityRole="button"
          accessibilityHint="Shows the answer"
          style={[styles.flash, { borderColor: colors.border }]}
        >
          <Text variant="subhead">{c.question}</Text>
          {open[i] && (
            <Text variant="callout" color="text-muted">
              {c.answer}
            </Text>
          )}
        </Pressable>
      ))}
    </View>
  );
}

function Quiz({ payload }: { payload: QuizPayload }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [picked, setPicked] = useState<Record<number, number>>({});
  const qs = payload?.questions ?? [];
  const answered = Object.keys(picked).length;
  const right = qs.filter((q, i) => picked[i] === q.correctIndex).length;
  return (
    <View style={styles.stack}>
      <Text variant="footnote" color="text-muted">
        {answered ? `${right} of ${answered} right so far` : `${qs.length} questions`}
      </Text>
      {qs.map((q, i) => (
        <Card key={i} eyebrow={`QUESTION ${i + 1}`}>
          <View style={styles.stack}>
            <Text variant="subhead">{q.question}</Text>
            {q.options.map((o, j) => {
              const chosen = picked[i] === j;
              const show = picked[i] !== undefined;
              const good = j === q.correctIndex;
              return (
                <Pressable
                  key={j}
                  disabled={show}
                  onPress={() => setPicked((p) => ({ ...p, [i]: j }))}
                  accessibilityRole="button"
                  accessibilityState={{ selected: chosen }}
                  style={[
                    styles.option,
                    { borderColor: show && good ? colors.success : show && chosen ? colors.danger : colors.border },
                  ]}
                >
                  <Text variant="callout">{o}</Text>
                </Pressable>
              );
            })}
            {picked[i] !== undefined && !!q.explanation && (
              <Text variant="footnote" color="text-muted">
                {q.explanation}
              </Text>
            )}
          </View>
        </Card>
      ))}
    </View>
  );
}

function Transcript({ segments }: { segments: { start: number; text: string }[] }) {
  const styles = useStyles();
  const stamp = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  return (
    <Card eyebrow="TRANSCRIPT">
      <View style={styles.list}>
        {segments.map((s, i) => (
          <Text key={i} variant="callout">
            <Text variant="caption" color="text-subtle">
              {stamp(s.start)}{' '}
            </Text>
            {s.text}
          </Text>
        ))}
      </View>
    </Card>
  );
}

/** Plays a shared recording's audio files one after another. API-served parts need the sign-in token. */
function SharedAudio({ chunks }: { chunks: AudioChunk[] }) {
  const styles = useStyles();
  const [idx, setIdx] = useState(0);
  const [token, setToken] = useState<string | null>(null);
  useEffect(() => {
    requireAccessToken()
      .then(setToken)
      .catch(() => setToken(''));
  }, []);
  const c = chunks[idx];
  const source = c && token !== null ? { uri: chunkUri(c), headers: c.direct || !token ? undefined : { Authorization: `Bearer ${token}` } } : null;
  const player = useAudioPlayer(source);
  const status = useAudioPlayerStatus(player);
  useEffect(() => {
    if (status.didJustFinish && idx < chunks.length - 1) setIdx(idx + 1);
  }, [status.didJustFinish, idx, chunks.length]);
  useEffect(() => {
    if (idx > 0) player.play();
  }, [idx, player]);
  return (
    <Card eyebrow="RECORDING">
      <View style={styles.row}>
        <Button
          label={status.playing ? 'Pause' : 'Play'}
          icon={status.playing ? 'pause' : 'play'}
          onPress={() => (status.playing ? player.pause() : player.play())}
          disabled={!status.isLoaded}
        />
        <Text variant="footnote" color="text-muted">
          {chunks.length > 1 ? `Part ${idx + 1} of ${chunks.length}` : status.isLoaded ? `${Math.round((status.duration || 0) / 60)} min` : 'Loading…'}
        </Text>
      </View>
    </Card>
  );
}

const useStyles = makeStyles(({ space, radius }) => ({
  stack: { gap: space[3] },
  list: { gap: space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  actions: { gap: space[2], marginTop: space[2] },
  flash: { borderWidth: 1, borderRadius: radius.md, padding: space[3], gap: space[2] },
  option: { borderWidth: 1.5, borderRadius: radius.sm, padding: space[3] },
  loading: { marginVertical: space[6] },
}));
