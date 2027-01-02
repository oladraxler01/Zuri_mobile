/** Sending a file to a bubble: three taps, and it arrives whatever the connection or the phone does. */
import React from 'react';
import { Share } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import BubbleScreen from '@/app/class/[id]';
import BubblesScreen from '@/app/class/index';
import { BubbleSendSync } from '@/components/bubbles/bubble-send-sync';
import { ApiError, apiRequest } from '@/services/api-client';
import type { Material } from '@/types/material';

let mockOnline = true;
let mockMaterials: Material[] = [];
let mockPicked: object = {};
const mockAdd = jest.fn();
const mockUpdate = jest.fn();
const mockRetry = jest.fn();
const mockAcademic = { syncFromServer: async () => {}, state: { courses: [{ id: 'l1', serverId: 'sc1', code: 'CSC 201', title: 'Programming' }] } };
jest.mock('expo-document-picker', () => ({ getDocumentAsync: async () => mockPicked }));
jest.mock('expo-router', () => {
  const { useEffect } = jest.requireActual('react');
  return {
    router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
    useLocalSearchParams: () => ({ id: 'cp1' }),
    useFocusEffect: (fn: () => void) => useEffect(fn, [fn]),
  };
});
jest.mock('@/context/session-context', () => ({ useSession: () => ({ user: { id: 'u1' } }) }));
jest.mock('@/context/network-context', () => ({ useNetwork: () => ({ isOnline: mockOnline }) }));
jest.mock('@/context/academic-context', () => ({
  useAcademic: () => mockAcademic,
}));
jest.mock('@/context/materials-context', () => ({
  useMaterials: () => ({ materials: mockMaterials, loaded: true, addMaterial: mockAdd, updateMaterial: mockUpdate, retryMaterial: mockRetry }),
}));
jest.mock('@/services/api-client', () => ({
  ...jest.requireActual('@/services/api-client'),
  apiRequest: jest.fn(),
  currentUser: () => ({ id: 'u1' }),
  loadAuth: async () => {},
}));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

const api = apiRequest as jest.Mock;
const pack = {
  id: 'cp1', code: 'AB23CD45', name: 'CSC 200 level', owner: 'Ada', owner_id: 'u1', is_owner: true, role: 'rep', status: 'approved', link_off: false, files: [], members: 1,
  courses: [{ id: 'p1', code: 'CSC 201', title: 'Programming', classes: 2, files: 0, my_course_id: 'sc1' }],
};
const waiting = (over: Partial<Material> = {}): Material =>
  ({ id: 'mat1', name: 'Week_3.pdf', uri: 'f', addedAt: '', category: 'notes', visibility: 'private', status: 'processing', serverId: 'm1', uploaded: true, sendTo: [{ pack: 'cp1', title: 'Week 3' }], ...over }) as Material;
const posts = () => api.mock.calls.filter(([, o]) => o?.method === 'POST');

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
  mockOnline = true;
  mockMaterials = [];
  mockPicked = { canceled: false, assets: [{ uri: 'file:///Week_3.pdf', name: 'Week_3.pdf', mimeType: 'application/pdf', size: 9 }] };
  api.mockImplementation(async (path: string) => (path.endsWith('/mine') ? { packs: [pack], can_approve: false } : pack));
});

describe('from the phone', () => {
  it('opens the picker at once, fills in the title, and one tap sends it', async () => {
    await render(<BubbleScreen />);
    await fireEvent.press(await screen.findByText('Add a file'));
    expect(await screen.findByDisplayValue('Week 3')).toBeTruthy();
    await fireEvent.press(screen.getByText('Send'));
    expect(mockAdd).toHaveBeenCalledWith(expect.objectContaining({ name: 'Week_3.pdf', sendTo: [{ pack: 'cp1', course: undefined, title: 'Week 3' }] }));
    await waitFor(() => expect(screen.queryByDisplayValue('Week 3')).toBeNull());
  });

  it('a course and another title can be chosen', async () => {
    await render(<BubbleScreen />);
    await fireEvent.press(await screen.findByText('Add a file'));
    await fireEvent.changeText(await screen.findByDisplayValue('Week 3'), 'Loops');
    await fireEvent.press(screen.getByRole('radio', { name: 'CSC 201' }));
    await fireEvent.press(screen.getByText('Send'));
    expect(mockAdd).toHaveBeenCalledWith(expect.objectContaining({ courseId: 'l1', sendTo: [{ pack: 'cp1', course: 'p1', title: 'Loops' }] }));
  });

  it('backing out of the picker changes nothing, and past questions are refused before uploading', async () => {
    mockPicked = { canceled: true };
    await render(<BubbleScreen />);
    await fireEvent.press(await screen.findByText('Add a file'));
    expect(screen.queryByText('Send')).toBeNull();
    mockPicked = { canceled: false, assets: [{ uri: 'x', name: 'CSC 201 past questions.pdf' }] };
    await fireEvent.press(screen.getByText('Add a file'));
    expect(await screen.findByText(/Past questions can’t go in a bubble/)).toBeTruthy();
    await fireEvent.press(screen.getByText('Send'));
    expect(mockAdd).not.toHaveBeenCalled();
  });
});

describe('the page for links', () => {
  it('has Share link and Add a file on each of mine', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await render(<BubblesScreen />);
    await fireEvent.press(await screen.findByLabelText('Share the link to CSC 200 level'));
    expect((share.mock.calls[0][0] as { message: string }).message).toContain('/c/AB23CD45');
    await fireEvent.press(screen.getByLabelText('Add a file to CSC 200 level'));
    expect(await screen.findByText('Send to CSC 200 level')).toBeTruthy();
  });

  it('shares one file with a bubble named after it', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await render(<BubblesScreen />);
    await fireEvent.press(await screen.findByText('Share one file'));
    await fireEvent.press(await screen.findByText('Make link'));
    expect(await screen.findByText('Your link is ready')).toBeTruthy();
    expect(api).toHaveBeenCalledWith('/academic/class-packs', { method: 'POST', body: { name: 'Week 3' } });
    expect(mockAdd).toHaveBeenCalledTimes(1);
    await fireEvent.press(screen.getAllByText('Share link').at(-1)!);
    expect((share.mock.calls.at(-1)![0] as { message: string }).message).toContain('/c/AB23CD45');
  });

  it('a link that couldn’t be made keeps the file and the title', async () => {
    await render(<BubblesScreen />);
    await fireEvent.press(await screen.findByText('Share one file'));
    api.mockRejectedValueOnce(new Error('Zuri is busy'));
    await fireEvent.press(await screen.findByText('Make link'));
    expect(await screen.findByText('Zuri is busy')).toBeTruthy();
    expect(screen.getByDisplayValue('Week 3')).toBeTruthy();
    expect(mockAdd).not.toHaveBeenCalled();
  });
});

describe('on its way', () => {
  it('goes in once it has uploaded, and is then forgotten', async () => {
    mockMaterials = [waiting()];
    await render(<BubbleSendSync />);
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith('mat1', { sendTo: undefined }));
    expect(posts()).toEqual([['/academic/class-packs/cp1/files', { method: 'POST', body: { material_id: 'm1', title: 'Week 3' } }]]);
  });

  it('waits for the upload and for a connection', async () => {
    mockMaterials = [waiting({ uploaded: false })];
    const view = await render(<BubbleSendSync />);
    await act(async () => {});
    expect(posts()).toHaveLength(0);
    await view.unmount();
    mockMaterials = [waiting()];
    api.mockRejectedValue(new ApiError('network', 'offline'));
    await render(<BubbleSendSync />);
    await waitFor(() => expect(posts().length).toBeGreaterThan(0));
    expect(mockUpdate).not.toHaveBeenCalled();
  });

  it('keeps trying when Zuri has a problem, and stops with the reason when it says no', async () => {
    mockMaterials = [waiting()];
    api.mockRejectedValue(new ApiError('server', 'Down', { status: 503 }));
    const view = await render(<BubbleSendSync />);
    await waitFor(() => expect(posts().length).toBeGreaterThan(0));
    expect(mockUpdate).not.toHaveBeenCalled();
    await view.unmount();
    api.mockRejectedValue(new ApiError('server', 'A bubble can have at most 200 files', { status: 400 }));
    await render(<BubbleSendSync />);
    await waitFor(() => expect(mockUpdate).toHaveBeenCalledWith('mat1', { sendTo: [{ pack: 'cp1', title: 'Week 3', error: 'A bubble can have at most 200 files' }] }));
  });

  it('shows in the bubble: uploading, waiting, and one to try again', async () => {
    mockMaterials = [waiting({ uploaded: false, status: 'uploading', progress: 0.4 })];
    let view = await render(<BubbleScreen />);
    expect(await screen.findByText('Uploading 40%')).toBeTruthy();
    await view.unmount();
    mockMaterials = [waiting({ uploaded: false, status: 'waiting' })];
    view = await render(<BubbleScreen />);
    expect(await screen.findByText('Goes by itself when you’re back online')).toBeTruthy();
    await view.unmount();
    mockMaterials = [waiting({ uploaded: false, status: 'failed' })];
    await render(<BubbleScreen />);
    await fireEvent.press(await screen.findByText('It didn’t upload. Tap to try again.'));
    expect(mockRetry).toHaveBeenCalledWith('mat1');
  });
});
