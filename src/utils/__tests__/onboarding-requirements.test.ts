import { coursesStepBlocker, timetableStepBlocker } from '@/utils/onboarding-requirements';

describe('sign-up requirements', () => {
  it('needs a course before the timetable step', () => {
    expect(coursesStepBlocker({ courses: 0, classes: 0 })).toMatch(/at least one course/);
    expect(coursesStepBlocker({ courses: 1, classes: 0 })).toBeNull();
  });

  it('needs a course and a class time before going on', () => {
    expect(timetableStepBlocker({ courses: 0, classes: 0 })).toMatch(/course first/);
    expect(timetableStepBlocker({ courses: 2, classes: 0 })).toMatch(/at least one class time/);
    expect(timetableStepBlocker({ courses: 2, classes: 3 })).toBeNull();
  });
});
