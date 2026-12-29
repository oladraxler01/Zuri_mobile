import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { loadJSON, saveJSON } from '@/utils/storage';
import { onReset } from '@/utils/reset';
import { useNetwork } from '@/context/network-context';
import { createProgressAdapter, PROGRESS_CLEAR_KEY, PROGRESS_EVENTS_KEY, progressSync } from '@/services/phase3/progress';

const KEY = 'lexi.progress.v1';

/**
 * A log of what the student does: quiz answers, flashcards, study sessions,
 * concept reviews. Mastery, the strength map, study history and course
 * activity are all computed from it. Saved on the phone, and on the server
 * when signed in and the server has it (services/phase3/progress.ts), so every
 * device's events end up in every device's log.
 */
export type ProgressEventType = 'quiz-answer' | 'flashcard' | 'study-session' | 'concept-reviewed';

export interface ProgressEvent {
  id: string;
  at: string;
  type: ProgressEventType;
  courseId?: string;
  courseCode?: string;
  /** concept the event is about, when known */
  concept?: string;
  /** for quiz answers and flashcards */
  correct?: boolean;
  /** lecture or material it came from */
  sourceId?: string;
  sourceKind?: 'lecture' | 'material';
  /** for study sessions */
  minutes?: number;
  label?: string;
}

interface ProgressContextType {
  events: ProgressEvent[];
  loaded: boolean;
  log: (e: Omit<ProgressEvent, 'id' | 'at'> & { at?: string }) => void;
  logMany: (es: (Omit<ProgressEvent, 'id' | 'at'> & { at?: string })[]) => void;
  clear: () => void;
}

const ProgressContext = createContext<ProgressContextType | undefined>(undefined);

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const [events, setEventsState] = useState<ProgressEvent[]>([]);
  const [loaded, setLoaded] = useState(false);
  const { isOnline } = useNetwork();
  // Always the latest log, for the sync adapter (which runs outside React).
  const ref = useRef<ProgressEvent[]>([]);
  const setEvents = (next: ProgressEvent[] | ((x: ProgressEvent[]) => ProgressEvent[])) => {
    ref.current = typeof next === 'function' ? next(ref.current) : next;
    setEventsState(ref.current);
  };

  // "Delete all my data" empties this store.
  useEffect(() => onReset(() => setEvents([])), []);

  useEffect(() => {
    loadJSON<ProgressEvent[]>(KEY).then((v) => {
      if (v) setEvents((now) => [...v, ...now]); // what they did while this was being read stays
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    if (loaded) saveJSON(KEY, events);
  }, [events, loaded]);

  useEffect(() => {
    if (!loaded) return;
    return progressSync.attach(createProgressAdapter({ get: () => ref.current, set: setEvents }));
  }, [loaded]);
  useEffect(() => {
    if (loaded && isOnline) progressSync.schedule(0);
  }, [loaded, isOnline]);
  const send = (made: ProgressEvent[]) => progressSync.enqueue({ key: PROGRESS_EVENTS_KEY, args: { ids: made.map((e) => e.id) } });

  const make = (e: Omit<ProgressEvent, 'id' | 'at'> & { at?: string }): ProgressEvent => ({
    ...e,
    id: `ev_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    at: e.at ?? new Date().toISOString(),
  });

  const value: ProgressContextType = {
    events,
    loaded,
    // Keep the most recent 3000 events; plenty for a semester.
    log: (e) => {
      const made = make(e);
      setEvents((x) => [...x, made].slice(-3000));
      send([made]);
    },
    logMany: (es) => {
      const made = es.map(make);
      setEvents((x) => [...x, ...made].slice(-3000));
      send(made);
    },
    clear: () => {
      setEvents([]);
      // Clears every device; events still waiting to go up are dropped with it.
      progressSync.enqueue({ key: PROGRESS_CLEAR_KEY }, { supersedes: [PROGRESS_EVENTS_KEY] });
    },
  };

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress() {
  const ctx = useContext(ProgressContext);
  if (!ctx) throw new Error('useProgress must be used within a ProgressProvider');
  return ctx;
}
