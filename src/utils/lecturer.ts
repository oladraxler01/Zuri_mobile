import type { TimetableSlot } from '@/context/academic-context';
import type { TaughtCourse } from '@/context/lecturer-context';
import type { Lecture } from '@/types/lecture';

/** The lecturer's teaching slots in the shared timetable shape (for countdowns, "today"). */
export function teachingTimetable(courses: TaughtCourse[]): TimetableSlot[] {
  return courses.flatMap((c) =>
    c.slots.map((s) => ({
      id: s.id,
      courseId: c.id,
      courseCode: c.code,
      day: s.day,
      startTime: s.startTime,
      endTime: s.endTime,
      venue: s.venue,
    }))
  );
}

/** Concepts from the lecturer's own processed lectures for a course. */
export function courseConcepts(courseId: string, lectures: Lecture[]): string[] {
  return Array.from(
    new Set(lectures.filter((l) => l.courseId === courseId && l.analysis).flatMap((l) => l.analysis!.concepts.map((c) => c.title)))
  );
}
