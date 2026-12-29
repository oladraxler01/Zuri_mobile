import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { askFirst } from '@/services/ask-first';
import { Layer, leaveLayer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { CardRunner } from '@/components/study/card-runner';
import { NoteLayer } from '@/components/study/note-layer';
import { QuizRunner } from '@/components/study/quiz-runner';
import { AudioPlayerBar } from '@/components/lecture/audio-player-bar';
import { openSharedFile, sharedFile } from '@/services/share-outside';
import { BottomSheet, Button, Text, TextField } from '@/theme';
import type { NoteSection } from '@/types/lecture';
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
import { PersonSheet } from '@/components/sharing/person-sheet';
import { when } from '@/components/sharing/shared-item-row';
import { useSchoolWords } from '@/context/school-words-context';
import { reword } from '@/utils/school-words';

const cacheKey = (id: string) => `zuri.shared.${id}.v1`;

/** One shared item: what it is, who shared it, and its content. Kept on the phone to open offline. */
export default function SharedItemScreen() {
  const words = useSchoolWords();
  const { id = '' } = useLocalSearchParams<{ id: string }>();
  const { isOnline } = useNetwork();
  const [item, setItem] = useState<SharedContentDTO | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [sheet, setSheet] = useSheet<'more' | 'report' | 'person'>();
  const [opened, setOpened] = useState(false);
  const [reason, setReason] = useState('');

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
      askFirst('That didn’t work', e instanceof Error ? reword(e.message, words) : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const openFile = () =>
    item?.material_id &&
    run('file', async () => {
      if (Platform.OS === 'web') await Linking.openURL(await sharedFileUrl(item.material_id!));
      else await openSharedFile(item.id, item.title, () => sharedFileUrl(item.material_id!));
    });

  const confirmRemove = () =>
    askFirst('Remove this post?', 'It’ll be removed for everyone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => run('remove', () => removeShared(id), leave) },
    ]);

  const sendReport = () =>
    run(
      'report',
      () => reportShared(id, reason.trim()),
      () => {
        setSheet(null);
        setReason('');
        askFirst('Report sent', 'Thanks. Zuri will review it.');
      }
    );

  const leave = () => leaveLayer('/library');
  const person = useMemo(() => item && { person: item.from, lecturer: item.official }, [item]);

  if (!item) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={error ? <Button label="Try again" onPress={load} block /> : undefined}>
        <Statement>{error ? 'That didn’t open' : isOnline ? 'Opening…' : 'You’re offline'}</Statement>
        {!!error && <Text color="text-muted">{reword(error, words)}</Text>}
      </Layer>
    );
  }
  if (item.ref_type === 'lecture' && !item.lecture) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={<Button label="OK" onPress={leave} block />}>
        <Statement>This was deleted</Statement>
        <Text color="text-muted">The person who shared it removed it.</Text>
      </Layer>
    );
  }
  if (opened) return <SharedContent item={item} online={isOnline} onLeave={() => setOpened(false)} />;

  const file = item.ref_type === 'material';
  const away = file && !isOnline && !sharedFile(item.id);
  return (
    <>
      <Layer
        focus
        leave="close"
        onLeave={leave}
        label={item.official ? `From your ${words.teacher}` : `From ${item.mine ? 'you' : personLabel(item.from)}`}
        footer={
          <>
            <Button label={away ? 'Open when online' : 'Open'} disabled={away} loading={busy === 'file'} onPress={file ? openFile : () => setOpened(true)} block />
            {isOnline && <TextLink center label="More" onPress={() => setSheet('more')} />}
          </>
        }
      >
        <Statement>{item.title}</Statement>
        <Text color="text-muted">{[KIND_LABEL[item.kind], item.course?.code, when(item.created_at)].filter(Boolean).join(' · ')}</Text>
        {!!item.note && <Text>“{item.note}”</Text>}
      </Layer>
      <BottomSheet visible={sheet === 'more'} onDismiss={() => setSheet(null)} title={item.title}>
        <Rows>
          {item.can_remove && (
            <Row
              icon="trash-outline"
              title="Remove for everyone"
              onPress={() => {
                setSheet(null);
                confirmRemove();
              }}
            />
          )}
          {!item.mine && (
            <Row
              icon="eye-off-outline"
              title="Hide it from my list"
              onPress={() => {
                setSheet(null);
                run('hide', () => hideShared(id), leave);
              }}
            />
          )}
          {!item.mine && <Row icon="flag-outline" title="Report this post" onPress={() => setSheet('report')} />}
          {!item.mine && <Row icon="ban-outline" title={`Report or block ${personLabel(item.from)}`} onPress={() => setSheet('person')} />}
        </Rows>
      </BottomSheet>
      <PersonSheet target={sheet === 'person' ? person : null} onClose={() => setSheet(null)} onChanged={leave} />
      <BottomSheet
        visible={sheet === 'report'}
        onDismiss={() => setSheet(null)}
        title="Report this post"
        primary={{ label: 'Send report', onPress: sendReport, loading: busy === 'report', disabled: !reason.trim() }}
      >
        <TextField label="What’s wrong?" value={reason} onChangeText={setReason} maxLength={500} placeholder={`e.g. Not ${words.course} material, or offensive`} multiline />
      </BottomSheet>
    </>
  );
}

/** What was shared, in the same full-screen readers the student's own lectures use. */
function SharedContent({ item, online, onLeave }: { item: SharedContentDTO; online: boolean; onLeave: () => void }) {
  if (item.kind === 'quiz' && item.ref_type !== 'lecture') {
    const questions = ((item.payload as QuizPayload)?.questions ?? []).map((q, i) => ({ ...q, id: String(i) }));
    if (questions.length) return <QuizRunner questions={questions} onLeave={onLeave} leaveLabel="Done" onFinish={() => {}} />;
  }
  if (item.kind === 'flashcards' && item.ref_type !== 'lecture') {
    const cards = (item.payload as FlashcardsPayload)?.cards ?? [];
    if (cards.length) return <CardRunner cards={cards} onLeave={onLeave} />;
  }
  if (item.kind === 'notes' && item.ref_type !== 'lecture') return <SharedNotes title={item.title} notes={(item.payload as NotesPayload)?.sections ?? []} onLeave={onLeave} />;
  const l = item.lecture;
  const segments = l ? (l.segments ?? []).map((g) => ({ start: g.start_ms / 1000, text: g.text })) : ((item.payload as TranscriptPayload)?.segments ?? []);
  return (
    <Layer leave="back" onLeave={onLeave} title={item.title}>
      {!!l?.summary && <Text>{l.summary}</Text>}
      {item.kind === 'recording' &&
        (l?.audio.available && l.audio.chunks.length ? (
          <SharedAudio chunks={l.audio.chunks} />
        ) : (
          <Text color="text-muted">{online ? 'No audio for this recording.' : 'The audio plays when you’re online.'}</Text>
        ))}
      {item.kind !== 'notes' &&
        segments.map((g, i) => (
          <Text key={i}>
            <Text variant="caption" color="text-muted">
              {`${Math.floor(g.start / 60)}:${String(Math.floor(g.start % 60)).padStart(2, '0')}  `}
            </Text>
            {g.text}
          </Text>
        ))}
    </Layer>
  );
}

function SharedNotes({ title, notes, onLeave }: { title: string; notes: NoteSection[]; onLeave: () => void }) {
  const [at, setAt] = useState<number | null>(null);
  if (at !== null) {
    const next = notes[at + 1];
    return <NoteLayer note={notes[at]} onLeave={() => setAt(null)} next={next ? { label: `Next: ${next.heading}`, onPress: () => setAt(at + 1) } : undefined} />;
  }
  return (
    <Layer leave="back" onLeave={onLeave} title={title}>
      <Rows>
        {notes.map((n, i) => (
          <Row key={i} icon="book-outline" title={n.heading} onPress={() => setAt(i)} />
        ))}
      </Rows>
    </Layer>
  );
}

/** Plays a shared recording's audio files one after another. API-served parts need the sign-in token. */
function SharedAudio({ chunks }: { chunks: AudioChunk[] }) {
  const [idx, setIdx] = useState(0);
  /** Moved to another part, by itself or by tapping: carry on playing there. */
  const moved = useRef(false);
  const go = (to: number) => {
    moved.current = true;
    setIdx(to);
  };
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
    if (status.didJustFinish && idx < chunks.length - 1) go(idx + 1);
  }, [status.didJustFinish, idx, chunks.length]);
  useEffect(() => {
    if (moved.current) player.play();
  }, [idx, player]);
  if (!status.isLoaded) return <Text color="text-muted">Loading the recording…</Text>;
  return <AudioPlayerBar player={player} status={status} fallbackDuration={0} part={chunks.length > 1 ? { index: idx, count: chunks.length, go } : undefined} />;
}
