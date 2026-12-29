import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import HistoryScreen from '@/app/history';
import { clearHistory, noteOpened, toggleShortcut, useHomeMemory } from '@/services/home-memory';
import { resetAllData } from '@/utils/reset';
import { STORAGE_KEYS } from '@/utils/storage';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), canGoBack: () => true, back: jest.fn() } }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('expo-file-system', () => ({ Directory: class { exists = false; }, Paths: { document: '' } }));
jest.mock('@/hooks/use-recording-sync', () => ({ useRecordingSync: () => ({ state: 'idle' }) }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ lectures: [{ id: 'l1', courseCode: 'CSC 201', analysis: { title: 'Binary trees' } }] }) }));
jest.mock('@/context/materials-context', () => ({ useMaterials: () => ({ materials: [] }) }));
jest.mock('@/context/academic-context', () => ({ useAcademic: () => ({ state: { courses: [{ id: 'c1', code: 'MTH 201', title: 'Calculus' }] } }) }));

const saved = async () => JSON.parse((await AsyncStorage.getItem(STORAGE_KEYS.homeMemory)) ?? 'null');
const tick = () => new Promise((r) => setTimeout(r, 5));

beforeEach(async () => {
  await act(() => resetAllData());
  jest.clearAllMocks();
});

it('lists what was opened last first, once each, without anything deleted', async () => {
  await noteOpened('lecture', 'l1');
  await tick();
  await noteOpened('course', 'c1');
  await tick();
  await noteOpened('material', 'gone');
  await tick();
  await noteOpened('lecture', 'l1');
  expect((await saved()).opened.map((o: { id: string }) => o.id)).toEqual(['l1', 'gone', 'c1']);

  await render(<HistoryScreen />);
  const rows = screen.getAllByRole('button').map((b) => b.props.accessibilityLabel).filter((l?: string) => l?.includes('Today'));
  expect(rows).toHaveLength(2);
  expect(rows[0]).toContain('Binary trees');
  expect(rows[1]).toContain('MTH 201, Calculus');
  await fireEvent.press(screen.getByLabelText(/Binary trees/));
  expect(router.push).toHaveBeenCalledWith('/lecture/l1');
});

it('says what will be here, and can be cleared', async () => {
  await noteOpened('course', 'c1');
  await render(<HistoryScreen />);
  await act(() => clearHistory());
  expect(screen.getByText('The lectures, files and courses you open will be here.')).toBeTruthy();
});

it('keeps seven shortcuts, the newest pick replacing the oldest, and forgets them with the account', async () => {
  const { result } = await renderHook(() => useHomeMemory());
  expect(result.current.shortcuts).toEqual(['research', 'timetable', 'course']);
  for (const id of ['files', 'lectures', 'questions', 'deadline'] as const) await act(() => toggleShortcut(id));
  expect(result.current.shortcuts).toHaveLength(7);
  await act(() => toggleShortcut('progress'));
  expect(result.current.shortcuts).toEqual(['timetable', 'course', 'files', 'lectures', 'questions', 'deadline', 'progress']);
  await act(() => toggleShortcut('course'));
  expect(result.current.shortcuts).toHaveLength(6);
  await act(() => noteOpened('lecture', 'l1'));
  await act(() => resetAllData());
  expect(result.current).toEqual({ opened: [], shortcuts: ['research', 'timetable', 'course'] });
  expect(await saved()).toBeNull();
});
