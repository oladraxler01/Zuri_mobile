import { buildBentoHome, formatMinutes, toPercent } from '@/utils/home-bento';
import type { CourseItem, TimetableSlot } from '@/context/academic-context';
import type { Assessment } from '@/types/planner';
import type { Lecture } from '@/types/lecture';
import type { ProgressEvent } from '@/context/progress-context';

// Friday 18 Dec 2026, 9:35 AM
const now = new Date(2026, 11, 18, 9, 35);
const course: CourseItem = { id: 'c1', code: 'CSC 201', title: 'Data Structures', units: 3 };
const slot: TimetableSlot = { id: 's1', courseId: 'c1', courseCode: 'CSC 201', day: 'Fri', startTime: '10:00 AM', endTime: '12:00 PM', venue: 'Faculty Lab 2' };
const asm = (over: Partial<Assessment>): Assessment => ({
  id: 'a', kind: 'assignment', courseId: 'c1', courseCode: 'CSC 201', title: 'Problem set 3', dueAt: new Date(2026, 11, 20, 23, 59).toISOString(),
  status: 'todo', steps: [], createdAt: now.toISOString(), ...over,
} as Assessment);
const lecture: Lecture = {
  id: 'l1', courseId: 'c1', courseCode: 'CSC 201', courseTitle: '', createdAt: new Date(2026, 11, 18, 8, 0).toISOString(), durationSeconds: 3600, status: 'ready',
  analysis: { source: 'server', title: 'DP', summary: '', transcript: [], concepts: [{ id: 'k', title: 'Tabulation', summary: '', icon: 'bulb-outline' }], questions: [], flashcards: [], notes: [] },
} as Lecture;
const ev = (over: Partial<ProgressEvent>): ProgressEvent => ({ id: Math.random().toString(), at: now.toISOString(), type: 'quiz-answer', ...over });

const empty = { courses: [], timetable: [], lectures: [], materials: [], assessments: [], events: [], now };

describe('buildBentoHome', () => {
  it('shows nothing made up for a new student', () => {
    const d = buildBentoHome(empty);
    expect(d.nextClass).toBeNull();
    expect(d.readiness).toBeNull();
    expect(d.weakTopic).toBeNull();
    expect(d.today).toBeNull();
    expect(d.due).toEqual([]);
    expect(d.week.minutes).toBe(0);
    expect(d.week.streak).toBe(0);
    expect(d.week.days).toHaveLength(7);
    expect(d.week.days[6].label).toBe('Fri');
  });

  it('finds the next class with its countdown', () => {
    const d = buildBentoHome({ ...empty, courses: [course], timetable: [slot] });
    expect(d.nextClass).toMatchObject({ courseCode: 'CSC 201', title: 'Data Structures', venue: 'Faculty Lab 2', when: 'in 25 min', inProgress: false });
  });

  it('lists the next two open items and skips done and sample ones', () => {
    const d = buildBentoHome({
      ...empty,
      assessments: [
        asm({ id: 'late', dueAt: new Date(2026, 11, 30).toISOString() }),
        asm({ id: 'done', status: 'done' }),
        asm({ id: 'a_seed1' }),
        asm({ id: 'soon' }),
        asm({ id: 'mid', dueAt: new Date(2026, 11, 24).toISOString() }),
      ],
    });
    expect(d.due.map((x) => x.id)).toEqual(['soon', 'mid']);
    expect(d.due[0].days).toBe(2);
  });

  it('works out readiness, the weak topic, study time and the streak from the progress log', () => {
    const yesterday = new Date(2026, 11, 17, 20).toISOString();
    const d = buildBentoHome({
      ...empty,
      courses: [course],
      timetable: [slot],
      lectures: [lecture],
      assessments: [asm({ id: 't', kind: 'test', title: 'Mid-semester test', dueAt: new Date(2026, 11, 24, 9).toISOString() })],
      events: [
        ev({ courseId: 'c1', concept: 'Tabulation', correct: false }),
        ev({ courseId: 'c1', concept: 'Tabulation', correct: true, at: yesterday }),
        ev({ type: 'study-session', minutes: 45 }),
        ev({ type: 'study-session', minutes: 30, at: yesterday }),
      ],
      weeklyGoalHours: 5,
    });
    expect(d.readiness).toMatchObject({ courseCode: 'CSC 201', label: 'CSC 201 test in 6 days' });
    expect(d.weakTopic).toMatchObject({ topic: 'Tabulation', courseId: 'c1' });
    expect(d.weakTopic!.percent).toBeLessThan(50);
    expect(d.week.minutes).toBe(75);
    expect(d.week.streak).toBe(2);
    expect(d.week.goalMinutes).toBe(300);
    expect(d.today).toMatchObject({ classes: 1, courses: 'CSC 201' });
  });

  it('prefers the server’s weak topics and reads 0–1 scores as percent', () => {
    const d = buildBentoHome({
      ...empty,
      courses: [{ ...course, serverId: 'srv1' }],
      weakTopics: [
        { course_id: 'srv1', course_code: 'CSC 201', topic: 'DP', subtopic: 'Tabulation', mastery_score: 0.39, status: 'weak', reason: '' },
        { course_id: 'srv1', course_code: 'CSC 201', topic: 'DP', subtopic: 'Memoization', mastery_score: 0.8, status: 'ok', reason: '' },
      ],
    });
    expect(d.weakTopic).toEqual({ courseId: 'c1', courseCode: 'CSC 201', topic: 'Tabulation', percent: 39 });
  });
});

describe('helpers', () => {
  it('formats minutes and scores', () => {
    expect(formatMinutes(222)).toBe('3h 42m');
    expect(formatMinutes(45)).toBe('45m');
    expect(formatMinutes(300)).toBe('5h');
    expect(toPercent(0.725)).toBe(73);
    expect(toPercent(72)).toBe(72);
  });
});
