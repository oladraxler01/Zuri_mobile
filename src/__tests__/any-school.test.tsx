/** Zuri is for students anywhere: any university can be typed in, and years are named the way it names them. */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import DepartmentScreen from '@/app/onboarding/department';
import InstitutionSelectScreen from '@/app/onboarding/institution';
import { levelLabel } from '@/utils/study-year';

const mockSet = jest.fn();
const mockPush = jest.fn();
let mockUniversity = 'University of Ghana';
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ setRole: jest.fn(), completeOnboarding: jest.fn() }) }));
jest.mock('@/context/academic-context', () => ({
  useAcademic: () => ({ state: { university: mockUniversity, department: '', level: '200L' }, setAcademicInfo: mockSet }),
}));

beforeEach(() => jest.clearAllMocks());

const type = (text: string) => fireEvent.changeText(screen.getByLabelText('Search your university'), text);

it('goes on with a university that isn’t in the list', async () => {
  await render(<InstitutionSelectScreen />);
  await type('  University of   Ghana ');
  await fireEvent.press(screen.getByText('Use “University of Ghana”'));
  expect(mockSet).toHaveBeenCalledWith({ university: 'University of Ghana' });
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/onboarding/profile-setup', params: { university: 'University of Ghana' } });
});

it('doesn’t offer one that is listed, or a couple of letters', async () => {
  await render(<InstitutionSelectScreen />);
  await type('veritas university');
  expect(screen.queryByText(/^Use “/)).toBeNull();
  expect(screen.getByText('Veritas University')).toBeTruthy();
  await type('un');
  expect(screen.queryByText(/^Use “/)).toBeNull();
});

it('asks for the year outside Nigeria and the level inside it', async () => {
  const view = await render(<DepartmentScreen />);
  await fireEvent.press(screen.getByText('Year 3'));
  await fireEvent.changeText(screen.getByLabelText('Department'), 'Law');
  await fireEvent.press(screen.getByText('Continue'));
  expect(mockSet).toHaveBeenCalledWith({ department: 'Law', level: '300L' });
  await view.unmount();
  mockUniversity = 'University of Lagos';
  await render(<DepartmentScreen />);
  expect(screen.getByText('300')).toBeTruthy();
  expect(screen.queryByText('Year 3')).toBeNull();
  expect([levelLabel('300L', 'University of Lagos'), levelLabel('300L', 'MIT')]).toEqual(['300 level', 'Year 3']);
});
