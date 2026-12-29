import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { askFirst } from '@/services/ask-first';
import { Row, Rows, TextLink } from '@/components/layers';
import { Text } from '@/theme';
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
export function GroupFeed({ courseId, lecturer, posted = 0 }: { courseId: string; lecturer: boolean; /** Goes up when something was just posted, so it shows at once. */ posted?: number }) {
  const words = useSchoolWords();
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

  useEffect(() => {
    if (posted) load();
  }, [posted]); // eslint-disable-line react-hooks/exhaustive-deps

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
      askFirst('That didn’t work', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const resolve = (r: ReportDTO, action: 'remove' | 'dismiss') =>
    resolveReport(r.id, action)
      .then(load)
      .catch((e) => askFirst('That didn’t work', e instanceof Error ? e.message : 'Please try again.'));

  const answerReport = (r: ReportDTO) =>
    askFirst(r.item?.title ?? 'Removed post', `“${r.reason}”${r.item ? `, about a post by ${personLabel(r.item.from)}` : ''}`, [
      { text: 'Keep it', style: 'cancel', onPress: () => resolve(r, 'dismiss') },
      { text: 'Remove it', style: 'destructive', onPress: () => resolve(r, 'remove') },
    ]);

  if (items === null && !error) return <Text color="text-muted">Loading…</Text>;
  return (
    <>
      {!!error && (
        <>
          <Text color="danger">{reword(error, words)}</Text>
          <TextLink label="Try again" onPress={load} />
        </>
      )}
      {items?.length === 0 && !waiting.length && <Text color="text-muted">Nothing shared yet.</Text>}
      <Rows>
        {lecturer && reports.map((r) => <Row key={r.id} icon="flag-outline" title={r.item?.title ?? 'Removed post'} hint="Reported" hintTone="warning" onPress={() => answerReport(r)} />)}
        {waiting.map((q) => (
          <SharedItemRow key={q.localId} item={queuedAsItem(q, ME)} error={q.error} />
        ))}
        {items?.map((it) => <SharedItemRow key={it.id} item={it} />)}
      </Rows>
      {!!next && isOnline && <TextLink label={busy === 'more' ? 'Loading…' : 'Show older'} onPress={more} />}
      {!lecturer && isOnline && <TextLink tone="text-muted" label={muted ? 'Notify me about classmates’ posts' : 'Mute classmates’ posts'} onPress={toggleMute} />}
    </>
  );
}
