/**
 * The words each kind of school uses. The data and permissions are the same
 * everywhere: a secondary-school teacher is the server's "lecturer" role, a
 * subject is a course, a term is a semester. Only the wording changes, and only
 * here: teacher and school screens never write "lecturer" or "course" themselves.
 * The web app's copy is src/lib/account/school-words.ts.
 */

export type SchoolKind = 'university' | 'secondary';

export interface SchoolWords {
  kind: SchoolKind;
  teacher: string;
  teachers: string;
  course: string;
  courses: string;
  /** One class that is taught, and the recording of it. */
  lecture: string;
  lectures: string;
  /** Part of the school year. */
  term: string;
  /** What identifies a student: "Matric number", "Admission number". */
  studentNumber: string;
  /** What people call the place itself: "Your university confirms…". */
  school: string;
  /** The formal word on the school's own screens. */
  institution: string;
  /** The area for people who run the school, and who it is for. */
  schoolArea: string;
  schoolHead: string;
  /** The people who run it, listed for someone choosing a role. */
  leaders: string;
  /** Roles the head gives out, and what people call them. */
  schoolRoles: string;
  titleExample: string;
  /** Parts of the school's structure. */
  faculty: string;
  faculties: string;
  programme: string;
  programmes: string;
  /** Levels to pick from for a course; none when the school doesn't use them. */
  levels: string[];
  /** Examples in forms. */
  codeExample: string;
  newCodeExample: string;
  departmentExample: string;
  staffIdExample: string;
  venueExample: string;
  examVenueExample: string;
  assignmentExample: string;
  emailExample: string;
}

const WORDS: Record<SchoolKind, SchoolWords> = {
  university: {
    kind: 'university',
    teacher: 'lecturer',
    teachers: 'lecturers',
    course: 'course',
    courses: 'courses',
    lecture: 'lecture',
    lectures: 'lectures',
    term: 'semester',
    studentNumber: 'Matric number',
    school: 'university',
    institution: 'institution',
    schoolArea: 'School Board',
    schoolHead: 'School Board',
    leaders: 'Vice-chancellor, dean, head of department, quality assurance or registry.',
    schoolRoles: 'Deans, heads of department, quality assurance, registry',
    titleExample: 'Rector or Deputy Vice-Chancellor',
    faculty: 'faculty',
    faculties: 'faculties',
    programme: 'programme',
    programmes: 'programmes',
    levels: ['100L', '200L', '300L', '400L', '500L'],
    codeExample: 'CSC 301',
    newCodeExample: 'CSC 305',
    departmentExample: 'Computer Science',
    staffIdExample: 'VU/STF/1042',
    venueExample: 'LT B',
    examVenueExample: 'Auditorium 1',
    assignmentExample: 'Recursion problem set',
    emailExample: 'bayo@uni.edu',
  },
  secondary: {
    kind: 'secondary',
    teacher: 'teacher',
    teachers: 'teachers',
    course: 'subject',
    courses: 'subjects',
    lecture: 'lesson',
    lectures: 'lessons',
    term: 'term',
    studentNumber: 'Admission number',
    school: 'school',
    institution: 'school',
    schoolArea: 'school',
    schoolHead: 'Principal',
    leaders: 'Principal, vice principal, head of department or school office.',
    schoolRoles: 'Heads of department, school office, bursar',
    titleExample: 'Vice Principal or Head of Science',
    faculty: 'section',
    faculties: 'sections',
    programme: 'class',
    programmes: 'classes',
    levels: [],
    codeExample: 'MTH SS2',
    newCodeExample: 'MTH SS2',
    departmentExample: 'Science',
    staffIdExample: 'STF/042',
    venueExample: 'Room 4',
    examVenueExample: 'School hall',
    assignmentExample: 'Algebra problem set',
    emailExample: 'bayo@school.edu',
  },
};

/** The kind the server gives with a membership; a university when it doesn't say. */
export function schoolKind(membership: { institution_kind?: unknown } | null | undefined): SchoolKind {
  return membership?.institution_kind === 'secondary' ? 'secondary' : 'university';
}

export const schoolWords = (kind: SchoolKind): SchoolWords => WORDS[kind];

/** "course" → "Course". */
export const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** "CSC 301 · 300L". Schools without levels show the code alone, or "MTH · Level 2" if one was set. */
export function codeAndLevel(code: string, level: string, words: SchoolWords): string {
  if (words.levels.length) return `${code} · ${level}`;
  const n = level.replace(/L$/i, '');
  return n ? `${code} · Level ${n}` : code;
}

// Longest first, so "lecturers" isn't read as "lecture".
const SWAPPED = ['teachers', 'teacher', 'lectures', 'lecture', 'courses', 'course', 'studentNumber', 'term', 'faculties', 'faculty', 'schoolArea', 'school'] as const;
const PATTERN = new RegExp(`\\b(${SWAPPED.map((k) => WORDS.university[k]).join('|')})\\b`, 'gi');

/**
 * The same swap for a message these screens didn't write, such as a server
 * error. A university's message is returned untouched. Never use it on what
 * people typed (titles, notices).
 */
export function reword(message: string, words: SchoolWords): string {
  if (words.kind === 'university') return message;
  return message.replace(PATTERN, (found, _word, at: number) => {
    if (/\bof $/i.test(message.slice(0, at)) && found === 'course') return found; // "of course"
    const key = SWAPPED.find((k) => WORDS.university[k].toLowerCase() === found.toLowerCase())!;
    return found[0] === found[0].toUpperCase() ? capital(words[key]) : words[key].toLowerCase();
  });
}
