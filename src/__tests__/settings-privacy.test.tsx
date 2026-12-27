/** Settings → Privacy & data: the app's own policy and terms, and no "Ask classmates" while it is off. */
import React from 'react';
import { Linking } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import SettingsScreen from '@/app/settings/[section]';
import { getClassmateSettings } from '@/services/classmates-api';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn(), canGoBack: () => true },
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
  useLocalSearchParams: () => ({ section: 'privacy' }),
}));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({ File: jest.fn(), Directory: jest.fn(), Paths: {} }));
jest.mock('@/hooks/use-zuri-fonts', () => ({ useZuriFonts: () => [true] }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/components/account/university-panel', () => ({ UniversityAccountPanel: () => null }));
jest.mock('@/services/notifications', () => ({ getNotificationPermission: jest.fn(), requestNotificationPermission: jest.fn() }));
jest.mock('@/services/monitoring', () => ({ monitoringEnabled: false, sendTestError: jest.fn(), reportError: jest.fn() }));
jest.mock('@/services/classmates-api', () => ({ getClassmateSettings: jest.fn(() => new Promise(() => {})), saveClassmateSettings: jest.fn() }));
jest.mock('@/context/academic-context', () => ({ useAcademic: () => ({ state: {} }) }));
jest.mock('@/context/session-context', () => ({ useSession: () => ({ user: { id: 'u1' }, signOut: jest.fn() }) }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ lectures: [] }) }));
jest.mock('@/context/materials-context', () => ({ useMaterials: () => ({ materials: [] }) }));
jest.mock('@/context/planner-context', () => ({ usePlanner: () => ({ assessments: [] }) }));
jest.mock('@/context/progress-context', () => ({ useProgress: () => ({ events: [] }) }));
jest.mock('@/context/conversations-context', () => ({ useConversations: () => ({ conversations: [] }) }));
jest.mock('@/context/research-context', () => ({ useResearch: () => ({ projects: [], papers: [] }) }));

it('links to the app privacy policy and the terms', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<SettingsScreen />);
  await fireEvent.press(screen.getByText('Policy and terms'));
  await fireEvent.press(screen.getByText('Privacy policy'));
  await fireEvent.press(screen.getByText('Terms'));
  expect(open.mock.calls.map((c) => c[0])).toEqual(['https://zurilearn.com/app-privacy', 'https://zurilearn.com/terms']);
  expect(getClassmateSettings).not.toHaveBeenCalled();
});
