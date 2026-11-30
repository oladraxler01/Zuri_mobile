import { relinkToCourses } from '@/utils/course-links';

const courses = [
  { id: 'new1', code: 'CSC 201' },
  { id: 'c2', code: 'MTH 101' },
];

describe('relinkToCourses', () => {
  it('re-links items whose course id is gone, by course code', () => {
    const out = relinkToCourses([{ id: 'l1', courseId: 'old1', courseCode: 'csc201' }], courses);
    expect(out?.[0].courseId).toBe('new1');
  });

  it('links items that had no course but have a matching code', () => {
    expect(relinkToCourses<{ id: string; courseId?: string; courseCode?: string }>([{ id: 'm1', courseCode: 'MTH 101' }], courses)?.[0].courseId).toBe('c2');
  });

  it('returns null when nothing changes', () => {
    expect(relinkToCourses([{ id: 'l1', courseId: 'c2', courseCode: 'MTH 101' }], courses)).toBeNull();
    expect(relinkToCourses([{ id: 'q', courseCode: 'Unsorted' }], courses)).toBeNull();
  });
});
