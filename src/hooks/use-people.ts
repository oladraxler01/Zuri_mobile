import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useNetwork } from '@/context/network-context';
import { useSession } from '@/context/session-context';
import { askFirst } from '@/services/ask-first';
import { listContacts, type ContactDTO } from '@/services/people-api';
import { loadJSON, saveJSON } from '@/utils/storage';

const CACHE_KEY = 'zuri.people.contacts.v1';

/** The student's contacts. They live on the server; the last list is kept to show offline. */
export function usePeople() {
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const [contacts, setContacts] = useState<ContactDTO[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    loadJSON<ContactDTO[]>(CACHE_KEY).then((c) => c && setContacts((now) => now ?? c));
  }, []);

  const load = useCallback(async () => {
    if (!user || !isOnline) return;
    try {
      const list = await listContacts();
      setContacts(list);
      setFailed(false);
      saveJSON(CACHE_KEY, list);
    } catch {
      setFailed(true);
    }
  }, [user, isOnline]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const act = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    try {
      await fn();
      await load();
    } catch (e) {
      askFirst('That didn’t work', e instanceof Error ? e.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const all = contacts ?? [];
  return {
    signedIn: !!user,
    isOnline,
    loading: contacts === null && !failed,
    failed: failed && contacts === null,
    people: all.filter((c) => c.status === 'accepted'),
    incoming: all.filter((c) => c.status === 'incoming'),
    sent: all.filter((c) => c.status === 'requested'),
    blocked: all.filter((c) => c.status === 'blocked'),
    busy,
    load,
    act,
  };
}
