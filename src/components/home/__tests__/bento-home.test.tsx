import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { BentoHomeSkeleton, BentoHomeView, type BentoActions } from '@/components/home/bento-home';
import type { BentoHomeData } from '@/utils/home-bento';

// Reanimated's native part isn't available in Jest.
jest.mock('react-native-reanimated', () => {
  const chain: Record<string, unknown> = {};
  for (const k of ['delay', 'duration', 'reduceMotion']) chain[k] = () => chain;
  return { __esModule: true, default: { View: jest.requireActual('react-native').View }, FadeInDown: chain, ReduceMotion: { System: 'system' } };
});

const data: BentoHomeData = {
  nextClass: { slotId: 's1', courseId: 'c1', courseCode: 'CSC 201', title: 'Data Structures', venue: 'Faculty Lab 2', startTime: '10:00 AM', when: 'in 25 min', inProgress: false },
  readiness: { courseId: 'c1', courseCode: 'CSC 201', percent: 35, label: 'CSC 201 test in 6 days' },
  week: { minutes: 222, streak: 4, goalMinutes: 300, days: [] },
  due: [{ id: 'a1', title: 'Problem set 3', courseCode: 'MTH 201', when: 'Due Sun, 11:59 PM', days: 2, icon: 'document-text-outline' }],
  weakTopic: { courseId: 'c1', courseCode: 'CSC 201', topic: 'Tabulation', percent: 39 },
  today: { classes: 2, todos: 4, courses: 'GET 203, CSC 201', pending: 0 },
};

const actions = (): BentoActions => ({
  startClass: jest.fn(), prepare: jest.fn(), joinOnline: jest.fn(), openCourse: jest.fn(), openStudyHistory: jest.fn(), openAssessment: jest.fn(),
  openPlan: jest.fn(), practise: jest.fn(), openRecap: jest.fn(), ask: jest.fn(), search: jest.fn(), notifications: jest.fn(), addTimetable: jest.fn(),
  uploadNotes: jest.fn(), addDeadline: jest.fn(), openStudy: jest.fn(), record: jest.fn(),
});

describe('BentoHomeView', () => {
  it('shows every tile and sends each tap to the right action', async () => {
    const a = actions();
    await render(<BentoHomeView data={data} dateLabel="Friday, 18 December" greeting="Morning, Tolu" unread={2} actions={a} />);
    expect(screen.getByText('UP NEXT · 10:00 AM')).toBeTruthy();
    expect(screen.getByText('35%')).toBeTruthy();
    expect(screen.getByText('Needs work')).toBeTruthy();
    expect(screen.getByText('3h 42m')).toBeTruthy();
    expect(screen.getByText('studied · goal 5h')).toBeTruthy();
    expect(screen.getByText('4-day streak')).toBeTruthy();
    expect(screen.getByText('2 days')).toBeTruthy();
    expect(screen.getByText('2 classes recapped')).toBeTruthy();

    await fireEvent.press(screen.getByLabelText('Start class, CSC 201'));
    expect(a.startClass).toHaveBeenCalledWith('c1');
    await fireEvent.press(screen.getByLabelText('Prepare for class'));
    expect(a.prepare).toHaveBeenCalledWith('s1');
    await fireEvent.press(screen.getByLabelText('Practise Tabulation'));
    expect(a.practise).toHaveBeenCalledWith('c1', 'Tabulation');
    await fireEvent.press(screen.getByLabelText('MTH 201 Problem set 3, Due Sun, 11:59 PM'));
    expect(a.openAssessment).toHaveBeenCalledWith('a1');
    await fireEvent.press(screen.getByText('Open recap'));
    expect(a.openRecap).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Ask Zuri about your classes'));
    expect(a.ask).toHaveBeenCalled();
    expect(screen.getByLabelText('Notifications, 2 unread')).toBeTruthy();
  });

  it('offers Join instead of Prepare for an online class', async () => {
    const a = actions();
    await render(<BentoHomeView data={{ ...data, nextClass: { ...data.nextClass!, meetingUrl: 'https://meet.google.com/abc-defg-hij' } }} dateLabel="x" greeting="Morning" unread={0} actions={a} />);
    await fireEvent.press(screen.getByLabelText('Join the online class'));
    expect(a.joinOnline).toHaveBeenCalledWith('https://meet.google.com/abc-defg-hij');
    expect(screen.queryByLabelText('Prepare for class')).toBeNull();
  });

  it('turns tiles with no data into one clear next step, with no numbers', async () => {
    const a = actions();
    await render(
      <BentoHomeView
        data={{ nextClass: null, readiness: null, week: { minutes: 0, streak: 0, goalMinutes: 300, days: [] }, due: [], weakTopic: null, today: null }}
        dateLabel="x"
        greeting="Morning"
        unread={0}
        actions={a}
      />
    );
    expect(screen.queryByText(/%/)).toBeNull();
    await fireEvent.press(screen.getByLabelText('Add your timetable'));
    expect(a.addTimetable).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Upload notes'));
    expect(a.uploadNotes).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Start studying'));
    expect(a.openStudy).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Add a deadline'));
    expect(a.addDeadline).toHaveBeenCalled();
    await fireEvent.press(screen.getByLabelText('Practise'));
    expect(a.openStudy).toHaveBeenCalledTimes(2);
    await fireEvent.press(screen.getByLabelText('Record class'));
    expect(a.record).toHaveBeenCalled();
  });

  it('has a loading skeleton', async () => {
    await render(<BentoHomeSkeleton />);
    expect(screen.getByLabelText('Loading your day')).toBeTruthy();
  });
});
