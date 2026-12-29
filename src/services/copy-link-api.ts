import type { CourseItem, TimetableSlot } from '@/context/academic-context';
import { apiRequest } from '@/services/api-client';
import { to12h, to24h } from '@/services/lecturer-api';
import type { Assessment, AssessmentKind } from '@/types/planner';
import { resolveTypedCourse } from '@/utils/course-match';
import { loadJSON, removeKey, saveJSON } from '@/utils/storage';

/**
 * Copy links (backend migration 080): send a course, its class times or deadlines to
 * classmates as one link, so only one person types them. What they add is their own copy.
 */

const BASE = '/academic/copy-links';
const enc = encodeURIComponent;
const DAYS: TimetableSlot['day'][] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; // the server's 0 to 6

export const copyLink = (code: string) => `https://app.zurilearn.com/s/${code}`;

interface CopyClass {
  day_of_week: number;
  start_time: string;
  end_time: string;
  venue: string | null;
  meeting_url: string | null;
}
export interface CopyCourse {
  code: string;
  title: string;
  units: number | null;
  lecturer: string | null;
  classes: CopyClass[];
}
export interface CopyDeadline {
  kind: AssessmentKind;
  title: string;
  course_code: string;
  course_title: string | null;
  due_at: string;
  venue: string | null;
  weight: number | null;
}
export interface CopyBody {
  title: string;
  courses: CopyCourse[];
  deadlines: CopyDeadline[];
}
export interface CopyContent extends CopyBody {
  code: string;
  mine: boolean;
}
/** What anyone with the link sees before signing in. */
export interface CopyPreview {
  code: string;
  title: string;
  courses: { code: string; title: string; classes: number }[];
  deadlines: number;
}

export const makeCopy = (body: CopyBody) => apiRequest<{ code: string }>(BASE, { method: 'POST', body });
export const previewCopy = (code: string) => apiRequest<CopyPreview>(`${BASE}/preview/${enc(code)}`, { auth: false });
export const openCopy = (code: string) => apiRequest<CopyContent>(`${BASE}/${enc(code)}`);
export const reportCopy = (code: string, reason: string) => apiRequest(`${BASE}/${enc(code)}/report`, { method: 'POST', body: { reason } });

// ─── Sending ───────────────────────────────────────────────────────

/** What goes in the link: never personal notes, ticked steps or anything already past. */
export function copyOf(title: string, courses: CourseItem[], timetable: TimetableSlot[], assessments: Assessment[], now = new Date()): CopyBody {
  const named = (id: string) => courses.find((c) => c.id === id)?.title ?? null;
  return {
    title,
    courses: courses.map((c) => ({
      code: c.code,
      title: c.title || c.code,
      units: c.units ?? null,
      lecturer: c.lecturer || null,
      classes: timetable
        .filter((s) => s.courseId === c.id)
        .map((s) => ({ day_of_week: DAYS.indexOf(s.day), start_time: to24h(s.startTime), end_time: to24h(s.endTime), venue: s.venue || null, meeting_url: s.meetingUrl || null }))
        .filter((s) => s.end_time > s.start_time), // the server refuses a class that ends before it starts
    })),
    deadlines: assessments
      .filter((a) => new Date(a.dueAt) > now)
      .map((a) => ({ kind: a.kind, title: a.title, course_code: a.courseCode, course_title: named(a.courseId), due_at: a.dueAt, venue: a.venue || null, weight: a.weight ?? null })),
  };
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "2 courses, 5 classes a week, 3 deadlines" */
export function whatsInCopy(p: { courses: number; classes: number; deadlines: number }): string {
  return [p.courses > 1 && plural(p.courses, 'course'), p.classes && `${plural(p.classes, 'class', 'classes')} a week`, p.deadlines && plural(p.deadlines, 'deadline')].filter(Boolean).join(', ');
}

const sizeOf = (b: Pick<CopyBody, 'courses' | 'deadlines'>) => ({ courses: b.courses.length, classes: b.courses.reduce((n, c) => n + c.classes.length, 0), deadlines: b.deadlines.length });

export function copyMessage(b: CopyBody, code: string): string {
  const inside = whatsInCopy(sizeOf(b));
  return `${b.title}${inside ? `: ${inside}` : ''}. Tap to add it to your Zuri, no typing:\n${copyLink(code)}`;
}

// ─── Adding what someone sent ──────────────────────────────────────

export interface CopyPlan {
  /** Courses to add or match, each with only the classes and deadlines that are new. */
  courses: { code: string; title: string; units: number; lecturer?: string; existingId?: string; classes: Omit<TimetableSlot, 'id' | 'courseId' | 'courseCode'>[]; deadlines: CopyDeadline[] }[];
  size: { courses: number; classes: number; deadlines: number };
}

const day = (iso: string) => new Date(iso).toDateString();
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * What a copy adds to what the student has. Nothing of theirs is changed: a course that already
 * has class times keeps them, and a deadline they have (same course, title and day) isn't added twice.
 */
export function planCopy(copy: Pick<CopyBody, 'courses' | 'deadlines'>, mine: { courses: CourseItem[]; timetable: TimetableSlot[]; assessments: Assessment[] }, now = new Date()): CopyPlan {
  const byCode = new Map<string, CopyPlan['courses'][number]>();
  const courseFor = (code: string, title: string | null, units?: number | null, lecturer?: string | null) => {
    const found = resolveTypedCourse(mine.courses, code) ?? { code };
    const key = found.code.toUpperCase();
    if (!byCode.has(key)) byCode.set(key, { code: found.code, title: title || found.code, units: units ?? 3, lecturer: lecturer || undefined, existingId: found.existingId, classes: [], deadlines: [] });
    return byCode.get(key)!;
  };
  for (const c of copy.courses) {
    const to = courseFor(c.code, c.title, c.units, c.lecturer);
    if (to.existingId && mine.timetable.some((s) => s.courseId === to.existingId)) continue;
    to.classes = c.classes.map((s) => ({ day: DAYS[s.day_of_week], startTime: to12h(s.start_time), endTime: to12h(s.end_time), venue: s.venue ?? '', meetingUrl: s.meeting_url ?? undefined }));
  }
  for (const d of copy.deadlines) {
    if (new Date(d.due_at) <= now) continue;
    const to = courseFor(d.course_code, d.course_title);
    const have = mine.assessments.some((a) => a.courseId === to.existingId && same(a.title, d.title) && day(a.dueAt) === day(d.due_at));
    if (!have) to.deadlines.push(d);
  }
  const courses = [...byCode.values()].filter((c) => !c.existingId || c.classes.length || c.deadlines.length);
  const sum = (f: (c: CopyPlan['courses'][number]) => number) => courses.reduce((n, c) => n + f(c), 0);
  return { courses, size: { courses: sum((c) => (c.existingId ? 0 : 1)), classes: sum((c) => c.classes.length), deadlines: sum((c) => c.deadlines.length) } };
}

// ─── A link opened before signing in ───────────────────────────────

const KEY = 'zuri.copy-link.v1';
const KEEP_MS = 7 * 24 * 60 * 60_000;

export const rememberCopyLink = (code: string) => saveJSON(KEY, { code, at: Date.now() });

/** The copy to add now that they're signed in, once. */
export async function takeCopyLink(): Promise<string | null> {
  const kept = await loadJSON<{ code: string; at: number }>(KEY).catch(() => null);
  if (!kept?.code) return null;
  removeKey(KEY);
  return Date.now() - kept.at < KEEP_MS ? kept.code : null;
}
