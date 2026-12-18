import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Button, ListGroup, StateView, Text, makeStyles, useTheme } from '@/theme';
import { ScreenShell } from '@/components/dashboard';
import { useSession } from '@/context/session-context';
import { useNetwork } from '@/context/network-context';
import { loadJSON, saveJSON } from '@/utils/storage';
import { getLibrary, queuedAsItem, type SharedItemDTO } from '@/services/sharing-api';
import { SharedItemRow } from '@/components/sharing/shared-item-row';
import { useShareQueue } from '@/components/sharing/share-queue-sync';

const CACHE_KEY = 'zuri.library.v1';

/** Everything shared with you: by contacts, and in every course you're in. Read offline from the last copy. */
export default function LibraryScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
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
  return (
    <ScreenShell back eyebrow="LIBRARY" title="Shared with you" edges={['top', 'bottom']}>
      <Text variant="callout" color="text-muted">
        Notes, flashcards, quizzes, recordings and files from your courses and contacts.
      </Text>
      {!user ? (
        <StateView kind="empty" icon="library-outline" title="Sign in first" body="Sign in to see what’s been shared with you." />
      ) : (
        <>
          {!isOnline && <StateView kind="offline" body="You’re offline. This is your last saved library." />}
          {!!error && <StateView kind="error" body={error} actionLabel="Try again" onAction={load} />}
          {queue.length > 0 && (
            <View style={styles.section}>
              <Text variant="caption" color="text-subtle">
                YOU SHARED, NOT SYNCED YET
              </Text>
              <ListGroup>
                {queue.map((q) => (
                  <SharedItemRow key={q.localId} item={queuedAsItem(q, me)} error={q.error} />
                ))}
              </ListGroup>
            </View>
          )}
          {items === null ? (
            !error && <ActivityIndicator color={colors.text} style={styles.loading} />
          ) : items.length === 0 ? (
            <StateView kind="empty" icon="library-outline" title="Nothing yet" body="When your lecturer, a classmate or a contact shares something, it appears here." />
          ) : (
            <ListGroup>
              {items.map((it) => (
                <SharedItemRow key={it.id} item={it} showCourse />
              ))}
            </ListGroup>
          )}
          {!!next && isOnline && <Button label="Load older" variant="secondary" onPress={more} loading={busy} />}
        </>
      )}
    </ScreenShell>
  );
}

const useStyles = makeStyles(({ space }) => ({
  section: { gap: space[2] },
  loading: { marginVertical: space[6] },
}));
