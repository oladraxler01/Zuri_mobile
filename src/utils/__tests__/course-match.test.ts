import { resolveTypedCourse } from '../course-match';

const courses = [
  { id: 'c1', code: 'CSC 101' },
  { id: 'c2', code: 'MTH201' },
  { id: 'c3', code: 'Research Methods' },
];

describe('resolveTypedCourse', () => {
  it('returns null when nothing was typed', () => {
    expect(resolveTypedCourse(courses, '')).toBeNull();
    expect(resolveTypedCourse(courses, '   ')).toBeNull();
  });

  it.each([
    ['csc101', 'c1'],
    ['CSC-101', 'c1'],
    [' csc 101 ', 'c1'],
    ['mth 201', 'c2'],
    ['research methods', 'c3'],
  ])('%s matches an existing course', (typed, id) => {
    expect(resolveTypedCourse(courses, typed)?.existingId).toBe(id);
  });

  it('tidies a new course code', () => {
    expect(resolveTypedCourse(courses, 'gst111')).toEqual({ code: 'GST 111', existingId: undefined });
  });

  it('keeps a course name as typed', () => {
    expect(resolveTypedCourse(courses, '  Field   Work ')).toEqual({ code: 'Field Work', existingId: undefined });
  });
});
