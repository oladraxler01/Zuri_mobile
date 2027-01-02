import { useSyncExternalStore } from 'react';
import type { TimetableSlot } from '@/context/academic-context';
import { apiRequest, isRefused } from '@/services/api-client';
import { onReset } from '@/utils/reset';
import { loadJSON, saveJSON } from '@/utils/storage';
import { localDateKey } from '@/utils/planner';
import { answerKey, classesOn, type ClassAnswer, type CompanionState, type SchoolStatus } from '@/utils/companion';

/**
 * What the student told Zuri about their classes and school, kept on the phone
 * (the notification plan reads it), plus the companion's server calls
 * (Backend MOBILE_API_GUIDE, "Companion").
 */

const KEY = 'lexi.companion.v1';
const fresh = (): CompanionState => ({ since: localDateKey(new Date()), answers: {}, school: 'in_session' });

let state: CompanionState = fresh();
let ready = false;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

function set(next: CompanionState, save = true) {
  state = next;
  if (save) saveJSON(KEY, state);
  listeners.forEach((fn) => fn());
}

onReset(() => set(fresh(), false));

export function loadCompanion(): Promise<void> {
  loading ??= loadJSON<CompanionState>(KEY).then((saved) => {
    ready = true;
    if (saved?.since) {
      // Answers older than a month are no use to anyone.
      const oldest = localDateKey(new Date(Date.now() - 31 * 86_400_000));
      const answers = Object.fromEntries(Object.entries(saved.answers ?? {}).filter(([k]) => k.slice(-10) >= oldest));
      set({ ...fresh(), ...saved, answers: { ...answers, ...state.answers } }, false);
    } else set(state); // starts the clock on `since`
  });
  return loading;
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** null until it has been read from the phone. */
export const useCompanion = (): CompanionState | null => useSyncExternalStore(subscribe, () => (ready ? state : null), () => null);

export function setClassAnswer(slotId: string, day: string, answer: ClassAnswer): void {
  set({ ...state, answers: { ...state.answers, [answerKey(slotId, day)]: answer } });
}

export function setSchoolStatus(school: SchoolStatus, until?: string): void {
  // `since` restarts, so classes missed before this answer don't count as silence again.
  set({ ...state, school, schoolUntil: school === 'in_session' ? undefined : until, askedSchoolOn: undefined, since: localDateKey(new Date()) });
}

export function markSchoolAsked(day: string): void {
  if (state.askedSchoolOn !== day) set({ ...state, askedSchoolOn: day });
}

export function markAnswered(question: string, choice: number): void {
  set({ ...state, answered: { day: localDateKey(new Date()), question, choice } });
}

/** Recording during class time says the class is on, so Zuri needn't ask (kept on the phone). */
export function noteRecordingStarted(timetable: TimetableSlot[], courseId?: string, now = new Date()): void {
  const running = classesOn(timetable, now).find(
    (c) => (!courseId || c.slot.courseId === courseId) && now.getTime() >= c.start.getTime() - 15 * 60_000 && now < c.end,
  );
  if (running && !state.answers[running.key]) setClassAnswer(running.slot.id, localDateKey(now), 'holding');
}

// ─── Server ─────────────────────────────────────────────────────────

export interface CheckInResult {
  classmates: { holding: number; cancelled: number; moved: number; venue: string | null };
}

export function sendCheckIn(input: { slot_id: string; date: string; status: ClassAnswer; new_venue?: string }): Promise<CheckInResult> {
  return apiRequest<CheckInResult>('/academic/companion/check-in', { method: 'POST', body: input });
}

export interface DailyQuestion {
  id: string;
  course_id: string;
  course_code: string;
  topic: string;
  question: string;
  options: string[];
  answer_index: number;
  explanation: string;
  /** What they picked, on this phone or another device. */
  answered_choice?: number | null;
}

/** Sends today's answer. Kept and sent later if there's no signal: a question on something Zuri taught is scored by it. */
export async function sendDailyAnswer(id: string, choice: number): Promise<void> {
  const unsent = { id, choice };
  set({ ...state, unsent });
  try {
    await apiRequest(`/academic/companion/question/${encodeURIComponent(id)}/answer`, { method: 'POST', body: { choice } });
  } catch (e) {
    if (!isRefused(e)) return;
  }
  if (state.unsent?.id === id) set({ ...state, unsent: undefined });
}

export async function getDailyQuestion(): Promise<DailyQuestion | null> {
  if (state.unsent) await sendDailyAnswer(state.unsent.id, state.unsent.choice);
  // The first student to open a topic waits while it is written.
  const res = await apiRequest<{ question: DailyQuestion | null }>('/academic/companion/question?lessons=1', { timeoutMs: 45_000 });
  return res.question;
}

export interface SchoolReport {
  from: string;
  to: string;
  days: number;
  activity: { students: number; active: number | null; active_percent: number | null } | null;
  classes: { course_id: string; course_code: string; title: string; held: number; cancelled: number; moved: number; unclear: number }[];
  topics: { course_id: string; course_code: string; topic: string; average: number; students: number }[];
  insights: string[];
  note: string;
}

export function getSchoolReport(days: number, institutionId?: string): Promise<SchoolReport> {
  const school = institutionId ? `&institution_id=${encodeURIComponent(institutionId)}` : '';
  return apiRequest<SchoolReport>(`/academic/companion/school-report?days=${days}${school}`);
}
