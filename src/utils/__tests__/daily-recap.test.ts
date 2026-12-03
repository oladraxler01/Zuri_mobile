import { buildDailyRecap } from '@/utils/daily-recap';
import type { Lecture } from '@/types/lecture';

const at = (h: number) => new Date(2027, 0, 11, h, 0).toISOString();
const lec = (over: Partial<Lecture>): Lecture => ({
  id: 'x', courseCode: 'CSC 201', courseTitle: '', createdAt: at(10), durationSeconds: 3600, status: 'ready',
  analysis: { source: 'server', title: 'Trees', summary: '', transcript: [], concepts: [{ id: 'a', title: 'Roots', summary: 'A tree has one root', icon: 'bulb-outline' }], questions: [], flashcards: [], notes: [] },
  ...over,
});

describe('buildDailyRecap', () => {
  it('lists the day’s ready classes in time order with their to-dos', () => {
    const r = buildDailyRecap(
      [
        lec({ id: 'b', createdAt: at(14), courseCode: 'MTH 101', classSessionId: 's1', analysis: { ...lec({}).analysis!, todos: [{ text: 'Problem set 2', dueDate: '2027-01-13' }] } }),
        lec({ id: 'a', createdAt: at(9) }),
        lec({ id: 'old', createdAt: new Date(2027, 0, 10, 9).toISOString() }),
        lec({ id: 'p', createdAt: at(16), status: 'processing', analysis: undefined }),
      ],
      '2027-01-11'
    );
    expect(r.classes.map((c) => c.lectureId)).toEqual(['a', 'b']);
    expect(r.classes[1].online).toBe(true);
    expect(r.todos).toEqual([{ text: 'Problem set 2', dueDate: '2027-01-13', courseCode: 'MTH 101', lectureId: 'b' }]);
    expect(r.pending).toBe(1);
  });
});
