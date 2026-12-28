/** Removing a course also stops the server's reminders for its classes. */
import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AcademicProvider, useAcademic } from '@/context/academic-context';
import * as api from '@/services/academic-api';
import { STORAGE_KEYS } from '@/utils/storage';

// Not hydrated: the provider keeps to the phone, so only the removal talks to the server.
jest.mock('@/context/session-context', () => ({ useSession: () => ({ hydrated: false, role: 'student', user: { id: 'me' } }) }));
jest.mock('@/services/api-config', () => ({ ...jest.requireActual('@/services/api-config'), isBackendConfigured: true }));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), currentUser: () => ({ id: 'me' }) }));
jest.mock('@/services/feature-flags', () => ({ loadFlags: () => Promise.resolve({}), isOn: () => true, useFlag: () => false }));
jest.mock('@/services/device-sync', () => ({ announceChange: jest.fn(), onRemoteChange: () => () => {} }));

const course = (id: string, catalogue: boolean) => ({ id, serverId: `srv-${id}`, code: id, title: id, units: 3, catalogue, onAcademic: true });
const slot = (id: string, courseId: string) => ({ id, serverId: `srv-${id}`, courseId, courseCode: courseId, day: 'Mon', startTime: '09:00 AM', endTime: '10:00 AM', venue: '' });

it.each([
  ['a school course: takes only its own classes off', 'cat', ['srv-s1'], 0],
  ['their own course: archives it', 'own', [], 1],
])('%s', async (_, id, slotsGone, archived) => {
  const deleteSlot = jest.spyOn(api, 'deleteTimetableSlot').mockResolvedValue(undefined);
  const archive = jest.spyOn(api, 'archiveAcademicCourse').mockResolvedValue(undefined);
  deleteSlot.mockClear();
  archive.mockClear();
  await AsyncStorage.setItem(STORAGE_KEYS.academic, JSON.stringify({ courses: [course('cat', true), course('own', false)], timetable: [slot('s1', 'cat'), slot('s2', 'own')] }));
  const { result } = await renderHook(() => useAcademic(), { wrapper: ({ children }: { children: React.ReactNode }) => <AcademicProvider>{children}</AcademicProvider> });
  await waitFor(() => expect(result.current.state.courses).toHaveLength(2));
  await act(async () => result.current.removeCourse(id));
  await waitFor(() => expect(deleteSlot.mock.calls.length + archive.mock.calls.length).toBe(1));
  expect(deleteSlot.mock.calls.map((c) => c[0])).toEqual(slotsGone);
  expect(archive).toHaveBeenCalledTimes(archived);
  expect(result.current.state.courses.map((c) => c.id)).toEqual([id === 'cat' ? 'own' : 'cat']);
  expect(result.current.state.timetable.map((t) => t.courseId)).toEqual([id === 'cat' ? 'own' : 'cat']);
});
