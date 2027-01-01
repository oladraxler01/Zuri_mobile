import { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { useAcademic } from '@/context/academic-context';
import { useNetwork } from '@/context/network-context';
import { useSession } from '@/context/session-context';
import { askFirst } from '@/services/ask-first';
import { myClasses, onBubbleChanged, type ClassPack } from '@/services/class-pack-api';
import { loadJSON, saveJSON } from '@/utils/storage';

const CACHE_KEY = 'zuri.class-packs.v2';
type Kept = { userId: string; packs: ClassPack[]; canApprove: boolean };

/** The bubbles this student is in or looks after. The last answer is kept to show offline. */
export function useClassPacks() {
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const { syncFromServer } = useAcademic();
  const userId = user?.id;
  const [data, setData] = useState<Kept | null>(null);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    loadJSON<Kept>(CACHE_KEY).then((c) => c && c.userId === userId && setData((now) => now ?? c));
  }, [userId]);

  // A file that finished uploading shows at once.
  useEffect(() => onBubbleChanged((p) => setData((d) => d && { ...d, packs: d.packs.map((x) => (x.id === p.id ? p : x)) })), []);

  const load = useCallback(async () => {
    if (!userId || !isOnline) return;
    try {
      const r = await myClasses();
      const next = { userId, packs: r.packs ?? [], canApprove: !!r.can_approve };
      setData(next);
      setFailed(false);
      setLoaded(true);
      saveJSON(CACHE_KEY, next);
      // Asking also brings this phone up to date with anything a rep changed.
      if (next.packs.length) syncFromServer().catch(() => {});
    } catch {
      setFailed(true);
    }
  }, [userId, isOnline, syncFromServer]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  /** Do one thing, then show how things stand. Resolves to false if it didn't work. */
  const act = async (key: string, fn: () => Promise<unknown>): Promise<boolean> => {
    setBusy(key);
    try {
      await fn();
      await load();
      return true;
    } catch (e) {
      askFirst('That didn’t work', e instanceof Error ? e.message : 'Please try again.');
      return false;
    } finally {
      setBusy(null);
    }
  };

  const mine = data?.userId === userId ? data : null;
  return { packs: mine?.packs ?? [], canApprove: !!mine?.canApprove, loading: !!userId && !mine && !failed && isOnline, failed: failed && !mine,
    /** Zuri has answered since this screen opened: what isn't in the list is gone. */
    loaded,
    asking: isOnline && !loaded && !failed,
    isOnline, busy, load, act };
}
