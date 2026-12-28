import React, { useCallback, useEffect, useState } from 'react';
import { router, useFocusEffect, type Href } from 'expo-router';
import { Layer, Rows, Statement, TextLink } from '@/components/layers';
import { Button, Text } from '@/theme';
import { useSession } from '@/context/session-context';
import { useNetwork } from '@/context/network-context';
import { loadJSON, saveJSON } from '@/utils/storage';
import { getLibrary, queuedAsItem, type SharedItemDTO } from '@/services/sharing-api';
import { SharedItemRow } from '@/components/sharing/shared-item-row';
import { useShareQueue } from '@/components/sharing/share-queue-sync';

const CACHE_KEY = 'zuri.library.v1';

/** Everything shared with you: by contacts, and in every course you're in. Read offline from the last copy. */
export default function LibraryScreen() {
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const queue = useShareQueue();
  const [items, setItems] = useState<SharedItemDTO[] | null>(null);
  const [next, setNext] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadJSON<SharedItemDTO[]>(CACHE_KEY).then((c) => c && setItems((x) => x ?? c));
  }, []);

  const load = useCallback(async () => {
    if (!user || !isOnline) return;
    setError('');
    try {
      const r = await getLibrary();
      setItems(r.items);
      setNext(r.next_before);
      saveJSON(CACHE_KEY, r.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Couldn’t load your library.');
    }
  }, [user, isOnline]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const more = async () => {
    if (!next) return;
    setBusy(true);
    try {
      const r = await getLibrary(next);
      setItems((x) => [...(x ?? []), ...r.items]);
      setNext(r.next_before);
    } catch {
      // The button stays for another try.
    } finally {
      setBusy(false);
    }
  };

  const me = { user_id: 'me', username: null, name: 'You' };
  if (!user || (items?.length === 0 && !queue.length)) {
    return (
      <Layer focus leave="back" leaveTo="/you/others" footer={user ? <Button variant="secondary" label="Add someone" onPress={() => router.push('/people/add' as Href)} block /> : undefined}>
        <Statement>{user ? 'Nothing shared yet' : 'Sign in first'}</Statement>
        <Text color="text-muted">What classmates and lecturers send you shows here.</Text>
      </Layer>
    );
  }
  return (
    <Layer leave="back" leaveTo="/you/others" title="Shared with you" onRefresh={load}>
      {!isOnline && <Text color="text-muted">You’re offline. This is your last saved list.</Text>}
      {!!error && (
        <>
          <Text color="danger">{error}</Text>
          <TextLink label="Try again" onPress={load} />
        </>
      )}
      {items === null && !error && <Text color="text-muted">Loading…</Text>}
      <Rows>
        {queue.map((q) => (
          <SharedItemRow key={q.localId} item={queuedAsItem(q, me)} error={q.error} />
        ))}
        {items?.map((it) => <SharedItemRow key={it.id} item={it} showCourse />)}
      </Rows>
      {!!next && isOnline && <TextLink label={busy ? 'Loading…' : 'Show older'} onPress={more} />}
    </Layer>
  );
}
