/** Changing classes and courses without starting again: easy to find, and it touches nothing else. */
import React from 'react';
import { Alert } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import CourseScreen from '@/app/course/[id]/index';
import CoursesScreen from '@/app/(tabs)/explore';
import TimetableScreen from '@/app/timetable';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true };
jest.mock('expo-router', () => ({
  get router() {
    return mockRouter;
  },
  useLocalSearchParams: () => ({ id: 'c1' }),
  Redirect: () => null,
}));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const mockCourses = [
  { id: 'c1', code: 'CSC 301', title: 'Algorithms', units: 3 },
  { id: 'c2', code: 'MTH 201', title: 'Calculus', units: 3 },
];
const slot = (id: string, courseId: string, day: string, startTime: string, endTime: string) => ({
  id, courseId, courseCode: mockCourses.find((c) => c.id === courseId)!.code, day, startTime, endTime, venue: 'LT1',
});
const mockValue = {
  state: { courses: mockCourses, timetable: [] as ReturnType<typeof slot>[] },
  hydrated: true,
  addCourse: jest.fn(),
  editCourse: jest.fn(),
  removeCourse: jest.fn(),
  addTimetableSlot: jest.fn(),
  updateTimetableSlot: jest.fn(),
  removeTimetableSlot: jest.fn(),
};
jest.mock('@/context/academic-context', () => ({ useAcademic: () => mockValue }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ lectures: [] }) }));
jest.mock('@/context/materials-context', () => ({ useMaterials: () => ({ materials: [] }) }));
jest.mock('@/context/planner-context', () => ({ usePlanner: () => ({ assessments: [] }) }));
jest.mock('@/hooks/use-classmates', () => ({ useClassmates: () => false }));
jest.mock('@/hooks/use-mastery', () => ({ useMastery: () => [] }));

beforeEach(() => {
  jest.clearAllMocks();
  mockValue.state.timetable = [slot('s2', 'c2', 'Wed', '02:00 PM', '04:00 PM'), slot('s1', 'c1', 'Mon', '09:00 AM', '11:00 AM')];
});

describe('Your timetable', () => {
  it('shows the whole week and changes only the class that was tapped', async () => {
    await render(<TimetableScreen />);
    expect(screen.getByText('Monday')).toBeTruthy();
    expect(screen.getByText('Wednesday')).toBeTruthy();
    await fireEvent.press(screen.getByText('Algorithms'));
    await fireEvent.press(screen.getByText('Thu'));
    await fireEvent.press(screen.getByText('Save changes'));
    expect(mockValue.updateTimetableSlot).toHaveBeenCalledTimes(1);
    expect(mockValue.updateTimetableSlot).toHaveBeenCalledWith('s1', expect.objectContaining({ courseId: 'c1', day: 'Thu', startTime: '09:00 AM' }));
    expect(mockValue.removeCourse).not.toHaveBeenCalled();
  });

  it('says when two classes clash', async () => {
    mockValue.state.timetable = [slot('s1', 'c1', 'Mon', '09:00 AM', '11:00 AM'), slot('s2', 'c2', 'Mon', '10:00 AM', '12:00 PM')];
    await render(<TimetableScreen />);
    expect(screen.getAllByText(/clashes with another class/)).toHaveLength(2);
  });

  it('offers both ways to start when it is empty', async () => {
    mockValue.state.timetable = [];
    await render(<TimetableScreen />);
    expect(screen.getByText('Add a class')).toBeTruthy();
    await fireEvent.press(screen.getByText('Use a photo or PDF'));
    expect(mockRouter.push).toHaveBeenCalledWith('/onboarding/student-timetable');
  });
});

it('opens the timetable from Courses', async () => {
  await render(<CoursesScreen />);
  await fireEvent.press(screen.getByLabelText('Your timetable'));
  expect(mockRouter.push).toHaveBeenCalledWith('/timetable');
});

describe('One course', () => {
  it('shows its class times without opening More', async () => {
    await render(<CourseScreen />);
    expect(screen.getByText('Mon 9:00 AM')).toBeTruthy();
    await fireEvent.press(screen.getByText('Class times'));
    expect(mockRouter.push).toHaveBeenCalledWith('/course/c1/times');
  });

  it('is removed only after a yes', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await render(<CourseScreen />);
    await fireEvent.press(screen.getByText('More'));
    await fireEvent.press(screen.getByText('Remove this course'));
    expect(mockValue.removeCourse).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0][2]!;
    buttons.find((b) => b.text === 'Remove')!.onPress!();
    expect(mockValue.removeCourse).toHaveBeenCalledWith('c1');
  });
});
