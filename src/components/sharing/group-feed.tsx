import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, Chip, ListGroup, ListRow, StateView, Text, makeStyles, useTheme } from '@/theme';
import { useNetwork } from '@/context/network-context';
import { loadJSON, saveJSON } from '@/utils/storage';
import { personLabel, type PersonCard } from '@/services/people-api';
import { getCourseReports, getFeed, queuedAsItem, resolveReport, setMuted, type ReportDTO, type SharedItemDTO } from '@/services/sharing-api';
import { SharedItemRow } from '@/components/sharing/shared-item-row';
import { useShareQueue } from '@/components/sharing/share-queue-sync';
import { useSchoolWords } from '@/context/school-words-context';
import { reword } from '@/utils/school-words';

const cacheKey = (id: string) => `zuri.groups.feed.${id}.v1`;
const ME: PersonCard = { user_id: 'me', username: null, name: 'You' };

/**
 * A course group's feed: what members shared, newest first, the lecturer's
 * posts marked official. Kept on the phone to read offline; shares made
 * offline show as "Not synced yet" until they're sent.
 */
export function GroupFeed({ courseId, lecturer, onShare }: { courseId: string; lecturer: boolean; onShare: () => void }) {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { isOnline } = useNetwork();
  const queue = useShareQueue();
  const [items, setItems] = useState<SharedItemDTO[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [muted, setMutedState] = useState(false);
  const [reports, setReports] = useState<ReportDTO[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    loadJSON<{ items: SharedItemDTO[]; muted: boolean }>(cacheKey(courseId)).then((c) => {
      if (!c) return;
      setItems((x) => x ?? c.items);
      setMutedState(c.muted);
    });
  }, [courseId]);

  const load = useCallback(async () => {
    if (!isOnline) return;
    setError('');
    try {
      const f = await getFeed(courseId);
      setItems(f.items);
      setNext(f.next_before);
      setMutedState(f.muted);
      saveJSON(cacheKey(courseId), { items: f.items, muted: f.muted });
      if (lecturer) setReports(await getCourseReports(courseId));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t load the feed.');
    }
  }, [courseId, isOnline, lecturer]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Reload when a queued share for this course has been sent.
  const waiting = queue.filter((q) => q.body.course_id === courseId);
  const waitingCount = waiting.length;
  const lastCount = useRef(waitingCount);
  useEffect(() => {
    if (waitingCount < lastCount.current) load();
    lastCount.current = waitingCount;
  }, [waitingCount, load]);

  const more = async () => {
    if (!next) return;
    setBusy('more');
    try {
      const f = await getFeed(courseId, next);
      setItems((x) => [...(x ?? []), ...f.items]);
      setNext(f.next_before);
    } catch {
      // The button stays for another try.
    } finally {
      setBusy(null);
    }
  };

  const toggleMute = async () => {
    setBusy('mute');
    try {
      await setMuted(courseId, !muted);
      setMutedState(!muted);
    } catch (e) {
      Alert.alert('That didn’t work', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const resolve = (r: ReportDTO, action: 'remove' | 'dismiss') =>
    resolveReport(r.id, action)
      .then(load)
      .catch((e) => Alert.alert('That didn’t work', e instanceof Error ? e.message : 'Please try again.'));

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <Button label="Share something" icon="share-outline" onPress={onShare} style={styles.grow} />
        {!lecturer && (
          <Chip
            label={muted ? 'Muted' : 'Notify me'}
            icon={muted ? 'notifications-off-outline' : 'notifications-outline'}
            selected={!muted}
            onPress={isOnline && busy !== 'mute' ? toggleMute : undefined}
          />
        )}
      </View>
      {!lecturer && muted && (
        <Text variant="footnote" color="text-muted">
          You won’t get notifications for classmates’ posts. Your {words.teacher}’s posts still notify you.
        </Text>
      )}

      {lecturer && reports.length > 0 && (
        <View style={styles.section}>
          <Text variant="caption" color="text-subtle">
            {`REPORTED (${reports.length})`}
          </Text>
          <ListGroup>
            {reports.map((r) => (
              <ListRow
                key={r.id}
                icon="flag-outline"
                title={r.item?.title ?? 'Removed post'}
                meta={`“${r.reason}”${r.item ? ` · by ${personLabel(r.item.from)}` : ''}`}
                trailing={
                  <View style={styles.row}>
                    <Button label="Remove" size="sm" variant="danger" onPress={() => resolve(r, 'remove')} />
                    <Button label="Keep" size="sm" variant="secondary" onPress={() => resolve(r, 'dismiss')} />
                  </View>
                }
              />
            ))}
          </ListGroup>
        </View>
      )}

      {!!error && <StateView kind="error" body={reword(error, words)} actionLabel="Try again" onAction={load} />}

      {items === null ? (
        !error && <ActivityIndicator color={colors.text} style={styles.loading} />
      ) : items.length === 0 && waiting.length === 0 ? (
        <StateView
          kind="empty"
          icon="albums-outline"
          title="Nothing shared yet"
          body={`Recordings, notes, flashcards, quizzes and files shared with this ${words.course} show up here.`}
          actionLabel="Share something"
          onAction={onShare}
        />
      ) : (
        <ListGroup>
          {waiting.map((q) => (
            <SharedItemRow key={q.localId} item={queuedAsItem(q, ME)} error={q.error} />
          ))}
          {items.map((it) => (
            <SharedItemRow key={it.id} item={it} />
          ))}
        </ListGroup>
      )}
      {!!next && isOnline && <Button label="Load older" variant="secondary" onPress={more} loading={busy === 'more'} />}
    </View>
  );
}

const useStyles = makeStyles(({ space }) => ({
  wrap: { gap: space[3] },
  row: { flexDirection: 'row', alignItems: 'center', gap: space[2] },
  grow: { flex: 1 },
  section: { gap: space[2] },
  loading: { marginVertical: space[6] },
}));
