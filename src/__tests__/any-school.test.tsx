/** Zuri is for students anywhere: any university can be typed in, and years are named the way it names them. */
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import InstitutionSelectScreen from '@/app/onboarding/institution';
import UniversityScreen from '@/app/profile/university';
import { levelLabel } from '@/utils/study-year';

const mockSet = jest.fn();
const mockPush = jest.fn();
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ setRole: jest.fn(), completeOnboarding: jest.fn() }) }));
jest.mock('@/context/academic-context', () => ({
  useAcademic: () => ({ state: { university: '' }, setAcademicInfo: mockSet }),
}));

beforeEach(() => jest.clearAllMocks());

const type = (text: string) => fireEvent.changeText(screen.getByLabelText('Search your university'), text);

it('goes on with a university that isn’t in the list', async () => {
  await render(<InstitutionSelectScreen />);
  await type('  University of   Ghana ');
  await fireEvent.press(screen.getByText('Use “University of Ghana”'));
  expect(mockSet).toHaveBeenCalledWith({ university: 'University of Ghana' });
  expect(mockPush).toHaveBeenCalledWith({ pathname: '/onboarding/role-select', params: { universityId: 'other', universityName: 'University of Ghana' } });
});

it('doesn’t offer one that is listed, or a couple of letters', async () => {
  await render(<InstitutionSelectScreen />);
  await type('veritas university');
  expect(screen.queryByText(/^Use “/)).toBeNull();
  expect(screen.getByText('Veritas University')).toBeTruthy();
  await type('un');
  expect(screen.queryByText(/^Use “/)).toBeNull();
});

it('can be changed later from You', async () => {
  await render(<UniversityScreen />);
  await type('University of Ghana');
  await fireEvent.press(screen.getByText('Use “University of Ghana”'));
  expect(mockSet).toHaveBeenCalledWith({ university: 'University of Ghana' });
});

it('names the year the way the university does, and as a level until one is chosen', () => {
  expect(['University of Lagos', 'MIT', ''].map((u) => levelLabel('300L', u))).toEqual(['300 level', 'Year 3', '300 level']);
});
