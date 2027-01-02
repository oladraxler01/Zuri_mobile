import type { CourseItem, TimetableSlot } from '@/context/academic-context';
import type { ProgressEvent } from '@/context/progress-context';
import type { Lecture } from '@/types/lecture';
import { CHALLENGES, FACTS, lineFor, THOUGHTS } from '@/utils/companion-lines';
import { localDateKey } from '@/utils/planner';
import { formatDuration, parseTimeOfDay } from '@/utils/time';

/**
 * Decides which friendly notifications to line up on the phone, from what is
 * already on the phone. No server and no internet needed, so it works the same
 * in every country. The plan is remade each time something changes or the app
 * opens, so a day further ahead only happens if the student stays away; that is
 * why the plan thins out by itself and ends after 30 days.
 */

export type CompanionLevel = 'full' | 'light' | 'off';
export type ClassAnswer = 'holding' | 'cancelled' | 'moved' | 'not_there';
export type SchoolStatus = 'in_session' | 'break' | 'strike' | 'exams';

export interface CompanionState {
  /** First day the companion ran on this phone: earlier classes were never asked about. */
  since: string;
  /** `${slotId}@${YYYY-MM-DD}` → what the student said. */
  answers: Record<string, ClassAnswer>;
  school: SchoolStatus;
  /** Classes are off until this day (break, strike or exams). */
  schoolUntil?: string;
  /** Day "Is school in session?" was last lined up for. */
  askedSchoolOn?: string;
  /** Today's question, once answered: opening it again never counts twice. */
  answered?: { day: string; question: string; choice: number };
  /** An answer the server hasn't got yet (no signal): sent the next time a question is fetched. */
  unsent?: { id: string; choice: number };
}

export interface PlannedNote {
  id: string;
  at: Date;
  title: string;
  body: string;
  /** Screen to open. */
  href: string;
  channel: 'class' | 'friendly';
}

export interface CompanionInput {
  now: Date;
  level: CompanionLevel;
  /** "Is this class holding?" messages. */
  classChecks: boolean;
  state: CompanionState;
  timetable: TimetableSlot[];
  courses: CourseItem[];
  lectures: Lecture[];
  events: ProgressEvent[];
}

export const MILESTONES = [3, 7, 14, 30, 50, 100, 200, 365];
/** Classes in a row without an answer or a recording before Zuri asks about the school instead. */
const SILENT_CLASSES = 4;
const DAILY_CAP: Record<CompanionLevel, number> = { full: 4, light: 2, off: 0 };
const DAY_NAMES: TimetableSlot['day'][] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Days after the last visit on which to say something, once the first week is over. */
const COMEBACK = [
  { days: 10, title: 'Your notes are where you left them', body: 'Pick one topic and give it five minutes. That’s enough for today.' },
  { days: 18, title: 'A small way back in', body: 'One question, one minute. Zuri picked today’s for you.' },
  { days: 30, title: 'Still here when you need it', body: 'This is Zuri’s last nudge. Everything you saved is safe, so come back any time.' },
];

export const answerKey = (slotId: string, day: string) => `${slotId}@${day}`;

const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const atMinute = (d: Date, minute: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(minute / 60), minute % 60);

export interface ClassOnDay {
  slot: TimetableSlot;
  key: string;
  start: Date;
  end: Date;
}

/** The timetable's classes on one day, earliest first. */
export function classesOn(timetable: TimetableSlot[], day: Date): ClassOnDay[] {
  return timetable
    .filter((s) => s.day === DAY_NAMES[day.getDay()])
    .map((slot) => {
      const from = parseTimeOfDay(slot.startTime);
      const to = parseTimeOfDay(slot.endTime);
      return { slot, key: answerKey(slot.id, localDateKey(day)), start: atMinute(day, from), end: atMinute(day, to > from ? to : from + 60) };
    })
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

const sameCourse = (l: Lecture, slot: TimetableSlot) => (l.courseId ? l.courseId === slot.courseId : l.courseCode === slot.courseCode);

/** Something was saved from this course that day. */
export function recordedOn(lectures: Lecture[], slot: TimetableSlot, day: string): boolean {
  return lectures.some((l) => sameCourse(l, slot) && localDateKey(new Date(l.createdAt)) === day);
}

export function streakOf(events: ProgressEvent[], now: Date): { days: number; activeToday: boolean } {
  const active = new Set(events.map((e) => localDateKey(new Date(e.at))));
  const activeToday = active.has(localDateKey(now));
  let cursor = activeToday ? now : addDays(now, -1);
  let days = 0;
  while (active.has(localDateKey(cursor))) {
    days++;
    cursor = addDays(cursor, -1);
  }
  return { days, activeToday };
}

/** Classes are off that day because of a break, strike or exams. */
export function classesPaused(state: CompanionState, day: string): boolean {
  return state.school !== 'in_session' && (!state.schoolUntil || day < state.schoolUntil);
}

/** Past classes in a row (newest first) that nobody answered or recorded. */
export function silentClasses(input: Pick<CompanionInput, 'now' | 'state' | 'timetable' | 'lectures'>): number {
  let silent = 0;
  for (let back = 0; back <= 14; back++) {
    const day = addDays(input.now, -back);
    const key = localDateKey(day);
    if (key < input.state.since) break;
    if (classesPaused(input.state, key)) continue;
    for (const c of classesOn(input.timetable, day).reverse()) {
      if (c.end > input.now) continue;
      if (input.state.answers[c.key] || recordedOn(input.lectures, c.slot, key)) return silent;
      silent++;
    }
  }
  return silent;
}

type Candidate = PlannedNote & { rank: number };

/** A flashcard or key idea from the student's own notes, a different one each day. */
function fromMyNotes(lectures: Lecture[], day: Date): { title: string; body: string } | null {
  const cards = lectures
    .filter((l) => l.status === 'ready' && l.analysis && l.analysis.source !== 'sample')
    .flatMap((l) => [
      ...l.analysis!.flashcards.map((f) => ({ title: `Quick one from ${l.courseCode}`, body: f.question })),
      ...l.analysis!.concepts.filter((c) => c.summary).map((c) => ({ title: `From your ${l.courseCode} notes: ${c.title}`, body: c.summary })),
    ])
    .filter((c) => c.body && c.body.length <= 220);
  if (!cards.length) return null;
  const n = Math.floor(addDays(day, 0).getTime() / 86_400_000);
  return cards[(n * 7) % cards.length];
}

function clock(d: Date): string {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function planCompanion(input: CompanionInput): PlannedNote[] {
  const { now, state, level } = input;
  if (level === 'off') return [];
  const out: PlannedNote[] = [];
  const today = localDateKey(now);
  const streak = streakOf(input.events, now);
  const askSchool = input.classChecks && !classesPaused(state, today) && silentClasses(input) >= SILENT_CLASSES;
  // Already delivered (8 AM has passed) within the last week: don't ask again yet.
  let schoolAsked = !!state.askedSchoolOn && state.askedSchoolOn > localDateKey(addDays(now, -7))
    && (state.askedSchoolOn < today || (state.askedSchoolOn === today && now.getHours() >= 8));

  for (let ahead = 0; ahead <= 6; ahead++) {
    const day = addDays(now, ahead);
    const key = localDateKey(day);
    const paused = classesPaused(state, key);
    const classes = paused ? [] : classesOn(input.timetable, day).filter((c) => state.answers[c.key] !== 'cancelled');
    const found: Candidate[] = [];
    const add = (rank: number, id: string, at: Date, title: string, body: string, href: string, channel: PlannedNote['channel'] = 'friendly') =>
      found.push({ rank, id: `zuri-${id}-${key}`, at, title, body, href, channel });

    // School questions replace class questions once nobody answers them.
    if (askSchool) {
      if (!schoolAsked && classes.length) {
        add(0, 'school', atMinute(day, 8 * 60), 'Is school in session?', 'You haven’t recorded or checked in to your last few classes. Tell Zuri if you’re on a break, and it will stay quiet about them.', '/companion/school', 'class');
        if (found.some((f) => f.at > now)) schoolAsked = true;
      }
    } else if (input.classChecks && ahead <= 2) {
      const open = classes.filter((c) => !state.answers[c.key] && !recordedOn(input.lectures, c.slot, key));
      open.slice(0, 2).forEach((c, i) =>
        add(i === 0 ? 1 : 5, `check${i}`, new Date(c.start.getTime() + 10 * 60_000), `Is ${c.slot.courseCode} holding?`,
          `It was due to start at ${clock(c.start)}${c.slot.venue ? ` in ${c.slot.venue}` : ''}. Tell Zuri if it’s on, cancelled or moved.`,
          `/companion/check-in?slotId=${encodeURIComponent(c.slot.id)}&date=${key}`, 'class'));
      const last = open.filter((c) => state.answers[c.key] !== 'not_there').at(-1);
      if (last && ahead <= 1) {
        add(3, 'missed', new Date(last.end.getTime() + 30 * 60_000), 'Nothing saved from class yet',
          `You had ${[...new Set(open.map((c) => c.slot.courseCode))].join(' and ')}. Write down two things you remember while they’re fresh.`,
          `/companion/check-in?slotId=${encodeURIComponent(last.slot.id)}&date=${key}`);
      }
    }

    // Streak: only today's or tomorrow's can still be saved.
    if (streak.days >= 2 && ahead === (streak.activeToday ? 1 : 0)) {
      add(1, 'streak', atMinute(day, 20 * 60), `Keep your ${streak.days}-day streak`, 'One question is enough, and it takes a minute.', '/companion');
    }
    if (ahead === 0 && streak.activeToday && MILESTONES.includes(streak.days)) {
      add(1, 'milestone', atMinute(day, 18 * 60 + 30), `${streak.days} days in a row`, 'That’s worth posting. Tap for a line you can share.', '/companion');
    }
    if (day.getDay() === 0 && input.events.some((e) => new Date(e.at) >= addDays(day, -6))) {
      add(2, 'week', atMinute(day, 18 * 60), 'Your week with Zuri is ready', 'See what you studied, what got stronger and what to try next.', '/companion/week');
    }

    // Morning: the day ahead, or a thought on a free day.
    if (ahead <= 4) {
      if (classes.length) {
        const first = classes[0];
        const wake = Math.max(6 * 60, Math.min(7 * 60 + 30, first.start.getHours() * 60 + first.start.getMinutes() - 90));
        add(4, 'morning', atMinute(day, wake), classes.length === 1 ? 'One class today' : `${classes.length} classes today`,
          `First up: ${first.slot.courseCode} at ${clock(first.start)}${first.slot.venue ? `, ${first.slot.venue}` : ''}. ${lineFor(THOUGHTS, day)}`, '/companion');
      } else {
        add(4, 'morning', atMinute(day, 9 * 60 + 30), 'Thought for today', lineFor(THOUGHTS, day), '/companion');
      }
    }

    // Afternoon: something to be curious about. Never during a class.
    if (ahead <= 2 || ahead === 4 || ahead === 6) {
      let at = atMinute(day, 13 * 60 + 30);
      for (const c of classes) if (at >= c.start && at < c.end) at = new Date(c.end.getTime() + 45 * 60_000);
      const mine = fromMyNotes(input.lectures, day);
      const turn = Math.floor(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()) / 86_400_000) % 4;
      if (turn === 0 || (turn === 2 && !mine)) add(2, 'afternoon', at, 'Zuri has a question for you', 'One question on something you’re learning. Can you get it first time?', '/companion');
      else if (turn === 2 && mine) add(2, 'afternoon', at, mine.title, mine.body, '/companion');
      else if (turn === 1) add(2, 'afternoon', at, 'Did you know?', lineFor(FACTS, day), '/companion');
      else add(2, 'afternoon', at, 'Today’s challenge', lineFor(CHALLENGES, day), '/companion');
    }

    // The most useful ones, within the day's limit and never on top of each other.
    const chosen: Candidate[] = [];
    for (const c of found.sort((a, b) => a.rank - b.rank || a.at.getTime() - b.at.getTime())) {
      if (chosen.length >= DAILY_CAP[level]) break;
      const minute = c.at.getHours() * 60 + c.at.getMinutes();
      if (c.at <= now || localDateKey(c.at) !== key || minute < 6 * 60 || minute > 21 * 60 + 30) continue;
      if (c.channel === 'friendly' && chosen.some((x) => Math.abs(x.at.getTime() - c.at.getTime()) < 45 * 60_000)) continue;
      chosen.push(c);
    }
    out.push(...chosen.map(({ rank: _rank, ...note }) => note));
  }

  // The day a break ends, however far off. Opening the app then brings class reminders back.
  if (state.school !== 'in_session' && state.schoolUntil && state.schoolUntil > today) {
    const [y, m, d] = state.schoolUntil.split('-').map(Number);
    out.push({
      id: 'zuri-back', at: new Date(y, m - 1, d, 8, 0), title: 'Is school back today?',
      body: 'Your time off was set to end today. Open Zuri, and class reminders start again.', href: '/companion/school', channel: 'class',
    });
  }
  for (const c of COMEBACK) {
    const day = addDays(now, c.days);
    out.push({ id: `zuri-back-${c.days}`, at: atMinute(day, 17 * 60), title: c.title, body: c.body, href: '/companion', channel: 'friendly' });
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}

// ─── Your week ──────────────────────────────────────────────────────

export interface WeekReport {
  minutes: number;
  answered: number;
  /** Percent right, once there are enough answers to mean something. */
  accuracy: number | null;
  streak: number;
  classes: { total: number; saved: number };
  strongest?: string;
  weakest?: string;
  insights: string[];
}

/** The last seven days, today included. Only real numbers; nothing is guessed. */
export function weekReport(input: Omit<CompanionInput, 'level' | 'classChecks'>): WeekReport {
  const from = addDays(input.now, -6);
  const before = addDays(input.now, -13);
  const week = input.events.filter((e) => new Date(e.at) >= from && new Date(e.at) <= input.now);
  const previous = input.events.filter((e) => new Date(e.at) >= before && new Date(e.at) < from);
  const mins = (es: ProgressEvent[]) => Math.round(es.reduce((n, e) => n + (e.type === 'study-session' ? e.minutes ?? 0 : 0), 0));
  const answers = week.filter((e) => e.type === 'quiz-answer' && typeof e.correct === 'boolean');
  const right = answers.filter((e) => e.correct).length;

  const topics = new Map<string, { right: number; total: number }>();
  for (const a of answers) {
    if (!a.concept) continue;
    const t = topics.get(a.concept) ?? { right: 0, total: 0 };
    topics.set(a.concept, { right: t.right + (a.correct ? 1 : 0), total: t.total + 1 });
  }
  const ranked = [...topics].filter(([, t]) => t.total >= 3).map(([name, t]) => ({ name, score: t.right / t.total })).sort((a, b) => b.score - a.score);
  const strongest = ranked[0] && ranked[0].score >= 0.7 ? ranked[0].name : undefined;
  const low = ranked.at(-1);
  const weakest = low && low.score < 0.6 ? low.name : undefined;

  const classes = { total: 0, saved: 0 };
  for (let i = 0; i <= 6; i++) {
    const day = addDays(from, i);
    const key = localDateKey(day);
    if (classesPaused(input.state, key)) continue;
    for (const c of classesOn(input.timetable, day)) {
      if (c.end > input.now || input.state.answers[c.key] === 'cancelled') continue;
      classes.total++;
      if (recordedOn(input.lectures, c.slot, key)) classes.saved++;
    }
  }

  const minutes = mins(week);
  const last = mins(previous);
  const insights: string[] = [];
  if (minutes && last) {
    const change = minutes - last;
    insights.push(
      Math.abs(change) < 10
        ? 'You studied about as much as the week before.'
        : `You studied ${formatDuration(Math.abs(change) * 60)} ${change > 0 ? 'more' : 'less'} than the week before.`,
    );
  }
  if (strongest) insights.push(`${strongest} is going well.`);
  if (weakest) insights.push(`${weakest} needs another look. Try five questions on it.`);
  if (classes.total >= 2) insights.push(`You saved notes from ${classes.saved} of ${classes.total} classes.`);
  if (!insights.length) insights.push('Answer a few questions this week, and Zuri can tell you what’s strong and what needs work.');
  return {
    minutes, answered: answers.length, accuracy: answers.length >= 5 ? Math.round((right / answers.length) * 100) : null,
    streak: streakOf(input.events, input.now).days, classes, strongest, weakest, insights,
  };
}
