import type { Lecture } from '@/types/lecture';
import type { Material } from '@/types/material';
import type { Assessment } from '@/types/planner';
import type { ProgressEvent } from '@/context/progress-context';
import type { CourseItem, TimetableSlot } from '@/context/academic-context';
import type { StudyStatsDTO, WeakTopicDTO } from '@/services/academic-api';
import { describeStart, upcomingClasses } from '@/utils/time';
import { daysUntil, describeDue, localDateKey } from '@/utils/planner';
import { courseMastery, overallMastery } from '@/utils/mastery';
import { buildDailyRecap } from '@/utils/daily-recap';

/**
 * Everything the Bento home shows, worked out from data the app already has.
 * Each tile is null when there's nothing real to put in it (the tile is hidden
 * then, never filled with made-up numbers).
 */

export interface BentoNextClass {
  slotId: string;
  courseId: string;
  courseCode: string;
  title: string;
  venue: string;
  /** "10:00 AM" */
  startTime: string;
  /** "in 25 min", "Happening now", "Tomorrow, 9:00 AM" */
  when: string;
  inProgress: boolean;
  meetingUrl?: string;
}

export interface BentoReadiness {
  courseId: string;
  courseCode: string;
  /** 0–100 */
  percent: number;
  /** "CSC 201 test in 6 days" */
  label: string;
}

export interface BentoWeek {
  minutes: number;
  /** minutes per day, oldest first, today last */
  days: { key: string; label: string; minutes: number }[];
  streak: number;
  /** the student's weekly goal (Settings), in minutes; 0 if not set */
  goalMinutes: number;
}

export interface BentoDue {
  id: string;
  title: string;
  courseCode: string;
  /** "Due Fri, 11:59 PM" */
  when: string;
  days: number;
  icon: 'document-text-outline' | 'calendar-outline';
}

export interface BentoWeakTopic {
  courseId: string;
  courseCode: string;
  topic: string;
  /** 0–100 */
  percent: number;
}

export interface BentoToday {
  classes: number;
  todos: number;
  /** "GET 203, CSC 201" */
  courses: string;
  /** still being turned into notes */
  pending: number;
}

export interface BentoHomeData {
  nextClass: BentoNextClass | null;
  readiness: BentoReadiness | null;
  week: BentoWeek;
  due: BentoDue[];
  weakTopic: BentoWeakTopic | null;
  today: BentoToday | null;
}

export interface BentoInput {
  courses: CourseItem[];
  timetable: TimetableSlot[];
  lectures: Lecture[];
  materials: Material[];
  assessments: Assessment[];
  events: ProgressEvent[];
  weakTopics?: WeakTopicDTO[];
  studyStats?: StudyStatsDTO | null;
  /** preferences.weeklyStudyHours */
  weeklyGoalHours?: number;
  now?: Date;
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Scores come as 0–1 or 0–100 depending on the endpoint. */
export function toPercent(score: number): number {
  return Math.max(0, Math.min(100, Math.round(score <= 1 ? score * 100 : score)));
}

export function buildBentoHome(input: BentoInput): BentoHomeData {
  const now = input.now ?? new Date();
  const courseById = new Map(input.courses.map((c) => [c.id, c]));

  // Next class
  const occ = upcomingClasses(input.timetable, now)[0];
  const nextClass: BentoNextClass | null = occ
    ? {
        slotId: occ.slot.id,
        courseId: occ.slot.courseId,
        courseCode: occ.slot.courseCode,
        title: courseById.get(occ.slot.courseId)?.title ?? '',
        venue: occ.slot.venue,
        startTime: occ.slot.startTime,
        when: describeStart(occ, now),
        inProgress: occ.inProgress,
        meetingUrl: occ.slot.meetingUrl,
      }
    : null;

  const open = input.assessments
    .filter((a) => a.status !== 'done' && !a.id.startsWith('a_seed'))
    .sort((a, b) => a.dueAt.localeCompare(b.dueAt));

  // Readiness: the next test or exam's course, else the next class's course.
  const exam = open.find((a) => (a.kind === 'exam' || a.kind === 'test') && new Date(a.dueAt) > now);
  const readinessCourse = exam?.courseId ?? nextClass?.courseId;
  let readiness: BentoReadiness | null = null;
  if (readinessCourse) {
    const pct = overallMastery(courseMastery(readinessCourse, input.lectures, input.materials, input.events));
    if (pct !== null) {
      const code = exam?.courseCode ?? courseById.get(readinessCourse)?.code ?? nextClass?.courseCode ?? '';
      const d = exam ? daysUntil(exam.dueAt, now) : null;
      readiness = {
        courseId: readinessCourse,
        courseCode: code,
        percent: pct,
        label: exam && d !== null ? `${code} ${exam.kind} ${d <= 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`}` : `${code} topics you've practised`,
      };
    }
  }

  // Study time over the last 7 days, from study sessions on this phone.
  const days: BentoWeek['days'] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    days.push({ key: localDateKey(d), label: WEEKDAY[d.getDay()], minutes: 0 });
  }
  const active = new Set<string>();
  for (const e of input.events) {
    const key = localDateKey(new Date(e.at));
    active.add(key);
    if (e.type !== 'study-session') continue;
    const day = days.find((x) => x.key === key);
    if (day) day.minutes += e.minutes ?? 0;
  }
  let streak = 0;
  const cursor = new Date(now);
  if (!active.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (active.has(localDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  if (input.studyStats?.current_streak && input.studyStats.current_streak > streak) streak = input.studyStats.current_streak;
  const week: BentoWeek = { minutes: days.reduce((n, d) => n + d.minutes, 0), days, streak, goalMinutes: Math.max(0, Math.round((input.weeklyGoalHours ?? 0) * 60)) };

  // Due soon: the next two open items.
  const due: BentoDue[] = open.slice(0, 2).map((a) => ({
    id: a.id,
    title: a.title,
    courseCode: a.courseCode,
    when: describeDue(a, now),
    days: daysUntil(a.dueAt, now),
    icon: a.kind === 'exam' || a.kind === 'test' ? 'calendar-outline' : 'document-text-outline',
  }));

  // Weak topic: the server's mastery model first, then what this phone has seen.
  let weakTopic: BentoWeakTopic | null = null;
  const server = [...(input.weakTopics ?? [])].sort((a, b) => a.mastery_score - b.mastery_score)[0];
  if (server) {
    const course = input.courses.find((c) => c.id === server.course_id || c.serverId === server.course_id || c.code === server.course_code);
    weakTopic = {
      courseId: course?.id ?? server.course_id,
      courseCode: server.course_code,
      topic: server.subtopic || server.topic,
      percent: toPercent(server.mastery_score),
    };
  } else {
    for (const c of input.courses) {
      const weak = courseMastery(c.id, input.lectures, input.materials, input.events).find((m) => m.level === 'weak' && m.score !== null);
      if (weak && (!weakTopic || weak.score! < weakTopic.percent)) {
        weakTopic = { courseId: c.id, courseCode: c.code, topic: weak.concept, percent: weak.score! };
      }
    }
  }

  // Today in class
  const recap = buildDailyRecap(input.lectures, localDateKey(now));
  const today: BentoToday | null =
    recap.classes.length || recap.pending
      ? {
          classes: recap.classes.length,
          todos: recap.todos.length,
          courses: recap.classes.map((c) => c.courseCode).join(', '),
          pending: recap.pending,
        }
      : null;

  return { nextClass, readiness, week, due, weakTopic, today };
}

/** "3h 42m" · "5h" · "45m" · "0m" */
export function formatMinutes(min: number): string {
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  if (!h) return `${m}m`;
  return m % 60 ? `${h}h ${m % 60}m` : `${h}h`;
}

/** "Good morning" etc. by the hour. */
export function greetingFor(now: Date): string {
  const h = now.getHours();
  return h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening';
}
