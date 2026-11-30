import type { CourseItem } from '@/context/academic-context';
import { normaliseCode } from './timetable-import';

/**
 * Work out the course for something the user typed, e.g. on the New deadline
 * screen (BUG-029). A course code ("csc101", "CSC-101") is tidied to "CSC 101";
 * anything else ("Research Methods") is kept as typed. If one of the user's
 * courses already has that code, its id comes back so no duplicate is added.
 * Null when nothing was typed.
 */
export function resolveTypedCourse(
  courses: Pick<CourseItem, 'id' | 'code'>[],
  typed: string
): { code: string; existingId?: string } | null {
  const raw = typed.replace(/\s+/g, ' ').trim();
  if (!raw) return null;
  const code = /[A-Za-z]{2,4}\s*-?\s*\d{3}/.test(raw) ? normaliseCode(raw) : raw;
  const key = code.toUpperCase();
  const existing = courses.find((c) => normaliseCode(c.code).toUpperCase() === key || c.code.trim().toUpperCase() === key);
  return { code, existingId: existing?.id };
}
