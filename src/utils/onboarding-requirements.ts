/**
 * What a student must add during sign-up before going on, so Home has their
 * real day from the first open: at least one course and one weekly class.
 * Importing a timetable (photo or PDF) adds both at once.
 */

export interface SetupCounts {
  courses: number;
  classes: number;
}

/** null when the student can go on, else one sentence on what's missing. */
export function coursesStepBlocker({ courses }: SetupCounts): string | null {
  return courses > 0 ? null : 'Add at least one course, or find your courses in your department timetable.';
}

export function timetableStepBlocker({ courses, classes }: SetupCounts): string | null {
  if (courses === 0) return 'Add a course first, or upload your timetable to add courses and classes together.';
  return classes > 0 ? null : 'Add at least one class time so Zuri can show your next class and remind you.';
}
