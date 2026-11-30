/**
 * Lectures and materials point at a course by its id on this phone. That id can
 * change (a course removed and added again, restored on a new phone, re-created by
 * a sync), which left lectures and documents missing from their course's page
 * (BUG-016, BUG-017). Each also remembers the course code, so when the id no
 * longer matches a course, find the course by code instead.
 */
const norm = (code: string) => code.replace(/\s+/g, '').toUpperCase();

export function relinkToCourses<T extends { courseId?: string; courseCode?: string }>(
  items: T[],
  courses: { id: string; code: string }[]
): T[] | null {
  if (!courses.length) return null;
  const ids = new Set(courses.map((c) => c.id));
  const byCode = new Map(courses.map((c) => [norm(c.code), c.id]));
  let changed = false;
  const out = items.map((item) => {
    if (item.courseId && ids.has(item.courseId)) return item;
    const match = item.courseCode ? byCode.get(norm(item.courseCode)) : undefined;
    if (!match || match === item.courseId) return item;
    changed = true;
    return { ...item, courseId: match };
  });
  return changed ? out : null;
}
