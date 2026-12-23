import type { ProgressEvent } from '@/context/progress-context';
import type { TimetableSlot } from '@/context/academic-context';
import type { Lecture } from '@/types/lecture';
import { CHALLENGES, FACTS, lineFor, THOUGHTS } from '@/utils/companion-lines';
import { answerKey, classesPaused, planCompanion, silentClasses, streakOf, weekReport, type CompanionInput, type PlannedNote } from '@/utils/companion';
import { localDateKey } from '@/utils/planner';

// Monday 7 September 2026, 7:00 AM on the phone.
const now = new Date(2026, 8, 7, 7, 0);
const slot = (id: string, day: TimetableSlot['day'], startTime: string, endTime: string, code = 'CSC 301'): TimetableSlot =>
  ({ id, courseId: code, courseCode: code, day, startTime, endTime, venue: 'Lab 2' });
const mon = slot('s1', 'Mon', '09:00 AM', '11:00 AM');
const day = (back: number, hour = 12) => new Date(2026, 8, 7 - back, hour);
const ev = (back: number, over: Partial<ProgressEvent> = {}): ProgressEvent => ({ id: `${back}${Math.random()}`, at: day(back).toISOString(), type: 'quiz-answer', ...over });
const lecture = (at: Date, over: Partial<Lecture> = {}): Lecture =>
  ({ id: 'l1', courseId: 'CSC 301', courseCode: 'CSC 301', courseTitle: '', createdAt: at.toISOString(), durationSeconds: 60, status: 'processing', ...over }) as Lecture;
const base: CompanionInput = {
  now, level: 'full', classChecks: true, state: { since: '2026-09-07', answers: {}, school: 'in_session' },
  timetable: [mon], courses: [], lectures: [], events: [],
};
const on = (notes: PlannedNote[], key: string) => notes.filter((n) => localDateKey(n.at) === key);
const has = (notes: PlannedNote[], id: string) => notes.some((n) => n.id === `zuri-${id}`);

describe('class checks', () => {
  it('asks ten minutes in, and mentions missing notes after class', () => {
    const notes = planCompanion(base);
    const check = notes.find((n) => n.id === 'zuri-check0-2026-09-07')!;
    expect(check.title).toBe('Is CSC 301 holding?');
    expect(check.at).toEqual(new Date(2026, 8, 7, 9, 10));
    expect(check.href).toBe('/companion/check-in?slotId=s1&date=2026-09-07');
    expect(has(notes, 'missed-2026-09-07')).toBe(true);
  });
  it('goes quiet once answered, cancelled or recorded', () => {
    const answered = planCompanion({ ...base, state: { ...base.state, answers: { [answerKey('s1', '2026-09-07')]: 'cancelled' } } });
    expect(has(answered, 'check0-2026-09-07')).toBe(false);
    expect(answered.find((n) => n.id === 'zuri-morning-2026-09-07')!.title).toBe('Thought for today');
    const recorded = planCompanion({ ...base, now: new Date(2026, 8, 7, 9, 5), lectures: [lecture(new Date(2026, 8, 7, 9, 4))] });
    expect(has(recorded, 'check0-2026-09-07') || has(recorded, 'missed-2026-09-07')).toBe(false);
  });
  it('can be switched off alone', () => {
    const notes = planCompanion({ ...base, classChecks: false });
    expect(notes.some((n) => /check|missed|school/.test(n.id))).toBe(false);
    expect(has(notes, 'morning-2026-09-07')).toBe(true);
  });
});

describe('is school in session?', () => {
  const daily = (['Mon', 'Tue', 'Wed', 'Thu', 'Fri'] as const).map((d, i) => slot(`d${i}`, d, '09:00 AM', '10:00 AM'));
  const silent = { ...base, timetable: daily, state: { ...base.state, since: '2026-09-01' } };
  it('replaces class questions after four silent classes, once a week', () => {
    expect(silentClasses(silent)).toBe(4);
    const notes = planCompanion(silent);
    expect(notes.filter((n) => n.id.includes('school')).map((n) => n.id)).toEqual(['zuri-school-2026-09-07']);
    expect(notes.some((n) => n.id.includes('check'))).toBe(false);
    const again = planCompanion({ ...silent, now: new Date(2026, 8, 7, 10, 30), state: { ...silent.state, askedSchoolOn: '2026-09-07' } });
    expect(again.some((n) => n.id.includes('school'))).toBe(false);
  });
  it('one recording means school is on', () => {
    expect(silentClasses({ ...silent, lectures: [lecture(new Date(2026, 8, 3, 9, 30))] })).toBe(1);
  });
  it('a break pauses classes, keeps the friendly ones and says when it ends', () => {
    const state = { ...base.state, school: 'break' as const, schoolUntil: '2026-10-05' };
    expect(classesPaused(state, '2026-10-04')).toBe(true);
    expect(classesPaused(state, '2026-10-05')).toBe(false);
    const notes = planCompanion({ ...base, state });
    expect(notes.some((n) => n.id.includes('check'))).toBe(false);
    expect(notes.find((n) => n.id === 'zuri-back')!.at).toEqual(new Date(2026, 9, 5, 8, 0));
    expect(has(notes, 'morning-2026-09-07')).toBe(true);
  });
});

describe('streaks', () => {
  it('protects today’s streak, or tomorrow’s once today is done', () => {
    const at = (events: ProgressEvent[]) => planCompanion({ ...base, events }).filter((n) => n.id.includes('streak')).map((n) => n.id);
    expect(at([ev(1), ev(2)])).toEqual(['zuri-streak-2026-09-07']);
    expect(at([{ ...ev(0), at: day(0, 6).toISOString() }, ev(1)])).toEqual(['zuri-streak-2026-09-08']);
    expect(at([ev(1)])).toEqual([]);
    expect(at([ev(2), ev(3)])).toEqual([]);
  });
  it('celebrates a milestone the day it is reached', () => {
    const events = [{ ...ev(0), at: day(0, 6).toISOString() }, ev(1), ev(2)];
    expect(streakOf(events, now)).toEqual({ days: 3, activeToday: true });
    expect(planCompanion({ ...base, events }).find((n) => n.id === 'zuri-milestone-2026-09-07')!.title).toBe('3 days in a row');
  });
});

describe('limits', () => {
  const busy: CompanionInput = {
    ...base, timetable: [mon, slot('s2', 'Mon', '12:00 PM', '02:00 PM', 'MTH 302'), slot('s3', 'Mon', '03:00 PM', '05:00 PM', 'PHY 301'), slot('s4', 'Tue', '07:00 AM', '08:00 AM')],
    events: [ev(1), ev(2), ev(3)],
  };
  it.each([['full', 4], ['light', 2], ['off', 0]] as const)('%s: at most %i a day, never at night', (level, cap) => {
    const notes = planCompanion({ ...busy, level });
    for (let i = 0; i < 7; i++) expect(on(notes, localDateKey(new Date(2026, 8, 7 + i))).length).toBeLessThanOrEqual(cap);
    for (const n of notes) {
      expect(n.at.getTime()).toBeGreaterThan(now.getTime());
      expect(n.at.getHours()).toBeGreaterThanOrEqual(6);
      expect(n.at.getHours() * 60 + n.at.getMinutes()).toBeLessThanOrEqual(21 * 60 + 30);
    }
    if (level === 'off') expect(notes).toEqual([]);
  });
  it('friendly notes never land during a class', () => {
    for (const n of on(planCompanion(busy), '2026-09-07').filter((x) => x.id.includes('afternoon'))) {
      const m = n.at.getHours() * 60 + n.at.getMinutes();
      expect((m >= 540 && m < 660) || (m >= 720 && m < 840) || (m >= 900 && m < 1020)).toBe(false);
    }
  });
  it('fades out when the student stays away, and stays well under the iPhone limit of 64', () => {
    const notes = planCompanion(busy);
    expect(notes.filter((n) => n.at > new Date(2026, 8, 14)).map((n) => n.id)).toEqual(['zuri-back-10', 'zuri-back-18', 'zuri-back-30']);
    expect(notes.length).toBeLessThan(30);
    expect(new Set(notes.map((n) => n.id)).size).toBe(notes.length);
  });
});

it('uses the student’s own notes in turn', () => {
  const analysis = { source: 'server', title: '', summary: '', transcript: [], questions: [], notes: [], concepts: [], flashcards: [{ question: 'What is a heap?', answer: 'A tree' }] };
  const notes = planCompanion({ ...base, now: new Date(2026, 8, 10, 7, 0), timetable: [], lectures: [lecture(day(5), { status: 'ready', analysis: analysis as Lecture['analysis'] })] });
  expect(notes.some((n) => n.title === 'Quick one from CSC 301' && n.body === 'What is a heap?')).toBe(true);
});

it('lines are short, unique, never dressed up as quotes, and change daily', () => {
  for (const lines of [THOUGHTS, FACTS, CHALLENGES]) {
    expect(new Set(lines).size).toBe(lines.length);
    for (const l of lines) expect(l.length).toBeLessThan(140);
    expect(lineFor(lines, now)).not.toBe(lineFor(lines, new Date(2026, 8, 8)));
  }
  for (const t of THOUGHTS) expect(t).not.toMatch(/—|["“]/);
});

describe('your week', () => {
  const report = (over: Partial<CompanionInput>) => weekReport({ ...base, now: new Date(2026, 8, 7, 20, 0), ...over });
  it('says nothing it cannot back up', () => {
    const r = report({ timetable: [] });
    expect(r).toMatchObject({ minutes: 0, answered: 0, accuracy: null, streak: 0 });
    expect(r.insights).toHaveLength(1);
  });
  it('finds the strong and weak topics and compares weeks', () => {
    const topic = (concept: string, right: number, total: number) => Array.from({ length: total }, (_, i) => ev(1, { concept, correct: i < right }));
    const r = report({
      events: [...topic('Heaps', 4, 4), ...topic('Graphs', 1, 4), ev(1, { type: 'study-session', minutes: 90 }), ev(8, { type: 'study-session', minutes: 30 })],
      lectures: [lecture(new Date(2026, 8, 7, 10, 0))],
    });
    expect(r).toMatchObject({ minutes: 90, answered: 8, accuracy: 63, strongest: 'Heaps', weakest: 'Graphs', classes: { total: 1, saved: 1 } });
    expect(r.insights[0]).toBe('You studied 1h 0m more than the week before.');
  });
});
