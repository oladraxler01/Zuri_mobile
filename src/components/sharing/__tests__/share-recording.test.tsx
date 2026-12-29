/** Sharing the recording itself: only once it's on Zuri, and only with the consent tick. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import '@/__tests__/helpers/unhurried';
import { ShareSheet, shareOptions } from '@/components/sharing/share-sheet';
import { share } from '@/services/sharing-api';
import { sendWithOtherApp } from '@/services/share-outside';
import type { Lecture } from '@/types/lecture';

jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: true }) }));
jest.mock('@/context/lectures-context', () => ({ useLectures: () => ({ lectures: [] }) }));
jest.mock('@/context/materials-context', () => ({ useMaterials: () => ({ materials: [] }) }));
jest.mock('@/services/groups-api', () => ({ listGroups: async () => [{ id: 'lc_1', code: 'CSC 301', my_status: 'active' }] }));
jest.mock('@/services/people-api', () => ({
  listContacts: async () => [{ user_id: 'u_2', name: 'Ada', status: 'accepted' }],
  personLabel: (p: { name: string }) => p.name,
}));
jest.mock('@/services/share-outside', () => ({ canSendWithOtherApp: () => true, sendWithOtherApp: jest.fn(async () => {}) }));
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
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  expect(share).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('checkbox', { name: /people recorded agreed/ }));
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  expect(share).toHaveBeenCalledWith(
    expect.objectContaining({ course_id: 'lc_1', kind: 'recording', ref_type: 'recording', ref_id: 'pr_1', consent: true }),
    true,
  );
});

const withNotes = { ...lecture(), analysis: { title: 'Sorting', notes: [{ heading: 'Quicksort', points: ['Pick a pivot'] }] } } as unknown as Lecture;
const openNotes = async () => {
  (share as jest.Mock).mockClear();
  await render(<ShareSheet visible onDismiss={() => {}} source={{ type: 'lecture', lecture: withNotes }} />);
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
};

it('sends to several at once and says so', async () => {
  await openNotes();
  await fireEvent.press(screen.getByText('CSC 301'));
  await fireEvent.press(screen.getByText('Ada'));
  await fireEvent.press(screen.getByRole('button', { name: 'Send to 2' }));
  expect((share as jest.Mock).mock.calls.map(([b]) => b.course_id ?? b.contact_id)).toEqual(['lc_1', 'u_2']);
  expect(screen.getByText('Shared with CSC 301 and Ada.')).toBeTruthy();
});

it('keeps only the ones that failed ticked, so nobody gets it twice', async () => {
  await openNotes();
  await fireEvent.press(screen.getByText('CSC 301'));
  await fireEvent.press(screen.getByText('Ada'));
  (share as jest.Mock).mockResolvedValueOnce({ id: 'sh_1' }).mockRejectedValueOnce(new Error('Not a contact'));
  await fireEvent.press(screen.getByRole('button', { name: 'Send to 2' }));
  expect(screen.getByText('Sent to CSC 301, but not to Ada: Not a contact')).toBeTruthy();
  (share as jest.Mock).mockClear();
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));
  expect((share as jest.Mock).mock.calls.map(([b]) => b.contact_id)).toEqual(['u_2']);
});

it('sends with another app without anyone on Zuri picked', async () => {
  await openNotes();
  await fireEvent.press(screen.getByText('Send with another app'));
  expect(sendWithOtherApp).toHaveBeenCalledWith(expect.anything(), 'notes', expect.stringContaining('Sorting'));
});
