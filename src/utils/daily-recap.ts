import type { Lecture, LectureTodo } from '@/types/lecture';
import { localDateKey } from '@/utils/planner';

export interface RecapClass {
  lectureId: string;
  courseCode: string;
  title: string;
  online: boolean;
  time: string;
  keyPoints: string[];
  todos: LectureTodo[];
}

export interface DailyRecap {
  date: string;
  classes: RecapClass[];
  todos: (LectureTodo & { courseCode: string; lectureId: string })[];
  /** Classes from that day still being turned into notes. */
  pending: number;
}

/**
 * Everything from one day's classes, recorded in person or taken online: each class's
 * key points and to-dos, earliest first. Built from the lectures on this phone.
 */
export function buildDailyRecap(lectures: Lecture[], date: string): DailyRecap {
  const sameDay = lectures.filter((l) => localDateKey(new Date(l.createdAt)) === date);
  const ready = sameDay
    .filter((l) => l.status === 'ready' && l.analysis && !l.analysis.notesPending)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const classes: RecapClass[] = ready.map((l) => ({
    lectureId: l.id,
    courseCode: l.courseCode,
    title: l.analysis!.title,
    online: !!l.classSessionId,
    time: new Date(l.createdAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
    keyPoints: l.analysis!.concepts.map((c) => c.summary || c.title).slice(0, 4),
    todos: l.analysis!.todos ?? [],
  }));
  return {
    date,
    classes,
    todos: classes.flatMap((c) => c.todos.map((t) => ({ ...t, courseCode: c.courseCode, lectureId: c.lectureId }))),
    pending: sameDay.filter((l) => l.status === 'processing' || l.status === 'uploading' || l.status === 'waiting').length,
  };
}

/** "2027-01-14" → "Thu 14 Jan" (the date as given when it can't be read). */
export function formatDueDate(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  if (!y || !m || !d) return date;
  return new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' });
}
