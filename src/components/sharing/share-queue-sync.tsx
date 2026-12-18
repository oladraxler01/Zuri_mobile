import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { useNetwork } from '@/context/network-context';
import { useSession } from '@/context/session-context';
import { flushQueue, onQueueChange, type QueuedShare } from '@/services/sharing-api';

/** Sends shares made offline once there's a connection (on reconnect and when the app comes back). */
export function ShareQueueSync() {
  const { isOnline } = useNetwork();
  const { user } = useSession();
  useEffect(() => {
    if (!isOnline || !user) return;
    flushQueue().catch(() => {});
    const sub = AppState.addEventListener('change', (s) => s === 'active' && flushQueue().catch(() => {}));
    return () => sub.remove();
  }, [isOnline, user]);
  return null;
}

/** Shares still waiting on this phone. */
export function useShareQueue(): QueuedShare[] {
  const [q, setQ] = useState<QueuedShare[]>([]);
  useEffect(() => onQueueChange(setQ), []);
  return q;
}
