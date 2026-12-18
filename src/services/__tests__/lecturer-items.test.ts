import { itemBody, itemFromDTO } from '@/services/lecturer-items';
import type { LecturerItemDTO } from '@/services/lecturer-api';

jest.mock('@/services/api-client', () => ({ apiRequest: jest.fn() }));

const dto = (over: Partial<LecturerItemDTO>): LecturerItemDTO => ({
  id: 'srv_1',
  client_id: 'qz_local',
  kind: 'quiz',
  lecturer_course_id: 'lc_srv',
  title: 'Week 3',
  status: 'draft',
  published: false,
  created_at: '2026-12-18T10:00:00Z',
  updated_at: '2026-12-18T10:00:00Z',
  ...over,
});

describe('lecturer items ↔ server', () => {
  it('sends quiz questions in the server shape', () => {
    const body = itemBody('quiz', {
      id: 'qz_local',
      courseId: 'lc_local',
      title: 'Week 3',
      source: 'Lecture',
      status: 'published',
      createdAt: '',
      questions: [{ id: 'q1', question: 'What is 2+2?', options: ['3', '4'], correctIndex: 1, explanation: '' }],
    });
    expect(body).toEqual({
      client_id: 'qz_local',
      title: 'Week 3',
      source: 'Lecture',
      status: 'published',
      questions: [{ id: 'q1', prompt: 'What is 2+2?', options: ['3', '4'], answer_index: 1 }],
    });
  });

  it('reads a server quiz back with the phone id and the local course id', () => {
    const q = itemFromDTO('quiz', dto({ questions: [{ id: 'q1', prompt: 'P', options: ['a', 'b'], answer_index: 0 }] }), 'lc_local');
    expect(q).toMatchObject({ id: 'qz_local', courseId: 'lc_local', status: 'draft', synced: true });
    expect((q as any).questions[0]).toEqual({ id: 'q1', question: 'P', options: ['a', 'b'], correctIndex: 0, explanation: '' });
  });

  it('maps revision packs, announcements and assessments', () => {
    expect(itemFromDTO('revision_pack', dto({ kind: 'revision_pack', status: 'published', sections: [{ heading: 'H', points: ['p'] }] }), 'c')).toMatchObject({
      published: true,
      sections: [{ heading: 'H', points: ['p'] }],
    });
    expect(itemFromDTO('announcement', dto({ kind: 'announcement', body: 'Hi', important: true }), 'c')).toMatchObject({ body: 'Hi', important: true });
    expect(itemFromDTO('assessment', dto({ kind: 'assessment', assessment_kind: 'exam', due_at: '2027-01-10T09:00:00Z' }), 'c')).toMatchObject({
      kind: 'exam',
      dueAt: '2027-01-10T09:00:00Z',
    });
    expect(itemFromDTO('assessment', dto({ kind: 'assessment', assessment_kind: 'unknown', due_at: null }), 'c')).toBeNull();
  });
});
