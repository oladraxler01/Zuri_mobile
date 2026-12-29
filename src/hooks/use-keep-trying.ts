import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { currentUser, loadAuth, onAuthChange } from '@/services/api-client';
import { isBackendConfigured } from '@/services/api-config';
import { useNetwork } from '@/context/network-context';

const EVERY_MS = 60_000;

/**
 * Carries on with work that is waiting: at once, when the connection returns, when the app comes back,
 * after signing in, and every minute meanwhile. A failed try alone never changes "online", so waiting for
 * that alone could mean waiting for ever.
 */
export function useKeepTrying(ready: boolean, waiting: boolean, go: () => void) {
  const { isOnline } = useNetwork();
  const latest = useRef(go);
  useEffect(() => {
    latest.current = go;
  });
  // Straight away, also for what was waiting when the app was closed.
  useEffect(() => {
    if (!ready || !isOnline) return;
    let here = true;
    // Signed out, every try would only end in "sign in again".
    loadAuth().then(() => here && (currentUser() || !isBackendConfigured) && latest.current());
    return () => {
      here = false;
    };
  }, [ready, isOnline]);
  useEffect(() => {
    if (!ready || !isOnline || !waiting) return;
    // Nothing can be sent while signed out; signing in starts it again.
    const again = () => {
      if (currentUser()) latest.current();
    };
    const timer = setInterval(again, EVERY_MS);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') again();
    });
    const off = onAuthChange(again);
    return () => {
      clearInterval(timer);
      sub?.remove();
      off();
    };
  }, [ready, isOnline, waiting]);
}
