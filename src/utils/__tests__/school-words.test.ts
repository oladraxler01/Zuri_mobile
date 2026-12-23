import { codeAndLevel, reword, schoolKind, schoolWords } from '../school-words';

const uni = schoolWords('university');
const sec = schoolWords('secondary');

describe('schoolKind', () => {
  it('is secondary only when the server says so', () => {
    expect(schoolKind({ institution_kind: 'secondary' })).toBe('secondary');
    expect(schoolKind({ institution_kind: 'university' })).toBe('university');
  });

  it.each([null, undefined, {}, { institution_kind: null }, { institution_kind: '' }, { institution_kind: 'nursery' }, { institution_kind: 2 }])(
    'missing or unknown is a university: %j',
    (m) => expect(schoolKind(m)).toBe('university')
  );
});

describe('schoolWords', () => {
  it('a university keeps the words the app always used', () => {
    expect(uni).toMatchObject({
      teacher: 'lecturer',
      course: 'course',
      lecture: 'lecture',
      term: 'semester',
      studentNumber: 'Matric number',
      schoolArea: 'School Board',
      schoolHead: 'School Board',
    });
  });

  it('a secondary school has teachers, subjects, terms, admission numbers and a principal', () => {
    expect(sec).toMatchObject({
      teacher: 'teacher',
      course: 'subject',
      lecture: 'lesson',
      term: 'term',
      studentNumber: 'Admission number',
      schoolArea: 'school',
      schoolHead: 'Principal',
    });
  });
});

describe('codeAndLevel', () => {
  it('shows university levels as before, and none for a school without them', () => {
    expect(codeAndLevel('CSC 301', '300L', uni)).toBe('CSC 301 · 300L');
    expect(codeAndLevel('MTH SS2', '', sec)).toBe('MTH SS2');
    expect(codeAndLevel('MTH', '2L', sec)).toBe('MTH · Level 2');
  });
});

describe('reword', () => {
  it('never touches a university’s message', () => {
    const m = 'Only a lecturer can add a course at your university.';
    expect(reword(m, uni)).toBe(m);
  });

  it('swaps whole words for a secondary school and keeps capitals', () => {
    expect(reword('Only a lecturer can add a course at your university.', sec)).toBe('Only a teacher can add a subject at your school.');
    expect(reword('Lecturers add courses. Course not found. Matric number missing this semester.', sec)).toBe(
      'Teachers add subjects. Subject not found. Admission number missing this term.'
    );
    expect(reword('Your lecture is a School Board matter.', sec)).toBe('Your lesson is a School matter.');
  });

  it('leaves other words alone', () => {
    expect(reword('Of course. The coursework and lectureship files are kept.', sec)).toBe('Of course. The coursework and lectureship files are kept.');
  });
});
