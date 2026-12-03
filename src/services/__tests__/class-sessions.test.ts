jest.mock('@/services/api-client', () => ({ apiRequest: jest.fn(), ApiError: class extends Error {} }));
import { lectureFromSession } from '@/services/class-sessions-api';

const courses = [{ id: 'c1', code: 'CSC 201', title: 'Data Structures', serverId: 'srv-c1' }];

describe('lectureFromSession', () => {
  it('turns a ready session into a lecture under its course', () => {
    const l = lectureFromSession(
      {
        id: 's1', course_id: 'srv-c1', source: 'web_capture', started_at: '2027-01-11T08:00:00Z', ended_at: '2027-01-11T10:00:00Z',
        status: 'ready', duration_seconds: 7200, summary: 'Trees.', key_points: ['A tree has a root'],
        todos: [{ text: 'Read chapter 4', due_date: '2027-01-14' }],
        questions: [{ question: 'Root?', options: ['a', 'b'], correct_index: 1 }], flashcards: [{ front: 'Q', back: 'A' }],
        transcript: [{ start: 0, end: 5, text: 'Good morning' }],
      },
      courses
    );
    expect(l).toMatchObject({ id: 'cls_s1', classSessionId: 's1', courseId: 'c1', courseCode: 'CSC 201', status: 'ready', durationSeconds: 7200 });
    expect(l.analysis?.todos).toEqual([{ text: 'Read chapter 4', dueDate: '2027-01-14' }]);
    expect(l.analysis?.questions[0].correctIndex).toBe(1);
    expect(l.analysis?.flashcards[0]).toEqual({ question: 'Q', answer: 'A' });
  });

  it('finds the course by code and shows a session still processing', () => {
    const l = lectureFromSession({ id: 's2', course_code: 'csc201', source: 'bot', started_at: '2027-01-11T08:00:00Z', status: 'processing' }, courses);
    expect(l.courseId).toBe('c1');
    expect(l.status).toBe('processing');
    expect(l.analysis).toBeUndefined();
  });
});
