/** What older versions filled in before the student had said anything. */
const FILLED_IN = { university: 'Veritas University', department: 'Computer Science', level: '200L' };

type Profile = { studentName: string; university: string; department: string; level: string; faculty: string };

/** Blanks those out, unless there's a name too: then the student went through set-up and chose them. */
export function withoutOldDefaults<T extends Profile>(saved: T): T {
  const untouched = !saved.studentName && (Object.keys(FILLED_IN) as (keyof typeof FILLED_IN)[]).every((k) => saved[k] === FILLED_IN[k]);
  return untouched ? { ...saved, university: '', department: '', level: '', faculty: '' } : saved;
}
