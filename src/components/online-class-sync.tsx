import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useFlag } from '@/services/feature-flags';
import { currentUser } from '@/services/api-client';
import { useLectures } from '@/context/lectures-context';
import { useAcademic } from '@/context/academic-context';
import { getClassSession, lectureFromSession, lectureIdFor, listClassSessions, type ClassSessionDTO } from '@/services/class-sessions-api';
import { localDateKey } from '@/utils/planner';

const DAYS_BACK = 7;
const REFRESH_MS = 3 * 60_000;
const PROCESSING_POLL_MS = 2 * 60_000;

/**
 * Brings online classes (captured on Zuri web or by the meeting bot) into the app
 * as lectures: the last 7 days, when the app opens or comes back, and every 2 minutes
 * while one is still being processed. Only with the online_classes_v1 flag. Renders nothing.
 */
export function OnlineClassSync() {
  const enabled = useFlag('online_classes_v1');
  const { lectures, loaded, importLectures, deletedClassSessionIds } = useLectures();
  const { state } = useAcademic();
  const lecturesRef = useRef(lectures);
  lecturesRef.current = lectures;
  const coursesRef = useRef(state.courses);
  coursesRef.current = state.courses;
  const lastRun = useRef(0);
  const running = useRef(false);

  const refresh = useCallback(async (force = false) => {
    if (!enabled || !loaded || !currentUser() || running.current) return;
    if (!force && Date.now() - lastRun.current < REFRESH_MS) return;
    running.current = true;
    lastRun.current = Date.now();
    try {
      const today = new Date();
      const days = Array.from({ length: DAYS_BACK }, (_, i) => localDateKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - i)));
      const lists = await Promise.allSettled(days.map((d) => listClassSessions(d)));
      const sessions = lists.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
      const deleted = new Set(deletedClassSessionIds());
      const incoming: ClassSessionDTO[] = [];
      for (const s of sessions) {
        if (deleted.has(s.id)) continue;
        const local = lecturesRef.current.find((l) => l.id === lectureIdFor(s.id));
        const done = s.status === 'ready' || s.status === 'failed';
        // Fetch the full notes once a class is done and we don't have them yet.
        if (done && !(local?.status === 'ready' && local.analysis)) {
          try {
            incoming.push(await getClassSession(s.id));
          } catch {
            incoming.push(s);
          }
        } else if (!done && !local) {
          incoming.push(s);
        }
      }
      importLectures(incoming.map((s) => lectureFromSession(s, coursesRef.current)));
    } catch (e) {
      console.warn('[online classes] refresh failed', e);
    } finally {
      running.current = false;
    }
  }, [enabled, loaded, importLectures, deletedClassSessionIds]);

  // On start, and whenever the app comes back to the front.
  useEffect(() => {
    refresh(true);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  // While a class is still being turned into notes, check again every 2 minutes.
  const processing = lectures.some((l) => l.classSessionId && l.status === 'processing');
  useEffect(() => {
    if (!processing) return;
    const t = setInterval(() => refresh(true), PROCESSING_POLL_MS);
    return () => clearInterval(t);
  }, [processing, refresh]);

  return null;
}
