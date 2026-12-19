/** Sharing the recording itself: only once it's on Zuri, and only with the consent tick. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { ShareSheet, shareOptions } from '@/components/sharing/share-sheet';
import { share } from '@/services/sharing-api';
import type { Lecture } from '@/types/lecture';

jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ lectures: [] }) }));
jest.mock('@/context/materials-context', () => ({ useMaterials: () => ({ materials: [] }) }));
jest.mock('@/services/groups-api', () => ({ listGroups: async () => [{ id: 'lc_1', code: 'CSC 301', my_status: 'active' }] }));
jest.mock('@/services/people-api', () => ({ listContacts: async () => [], personLabel: () => '' }));
jest.mock('@/services/sharing-api', () => ({ ...jest.requireActual('@/services/sharing-api'), share: jest.fn().mockResolvedValue({ id: 'sh_1' }) }));

const lecture = (backup?: Lecture['backup']) =>
  ({
    id: 'lec_1',
    courseCode: 'CSC 301',
    courseTitle: 'Algorithms',
    createdAt: '2026-12-01T10:00:00Z',
    durationSeconds: 60,
    audioUri: 'a.m4a',
    status: 'failed',
    backup,
  }) as Lecture;
const kinds = (l: Lecture) => shareOptions({ type: 'lecture', lecture: l }).map((o) => o.kind);

it('offers the recording only while Zuri has it', () => {
  expect(kinds(lecture())).toEqual([]);
  expect(kinds(lecture({ state: 'refused' }))).toEqual([]);
  expect(kinds(lecture({ state: 'synced', id: 'pr_1', until: '2020-01-01T00:00:00Z' }))).toEqual([]);
  expect(kinds(lecture({ state: 'synced', id: 'pr_1', until: '2099-01-01T00:00:00Z' }))).toEqual(['recording']);
});

it('needs the consent tick, then shares by reference', async () => {
  await render(<ShareSheet visible onDismiss={() => {}} source={{ type: 'lecture', lecture: lecture({ state: 'synced', id: 'pr_1' }) }} />);
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
  await fireEvent.press(screen.getByText('CSC 301'));
  await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
  expect(share).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('checkbox'));
  await fireEvent.press(screen.getByRole('button', { name: 'Share' }));
  expect(share).toHaveBeenCalledWith(
    expect.objectContaining({ course_id: 'lc_1', kind: 'recording', ref_type: 'recording', ref_id: 'pr_1', consent: true }),
    true,
  );
});
