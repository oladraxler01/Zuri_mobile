/** The pop-up (and full block) for a newer version in the App Store / Google Play. */
import React from 'react';
import { Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import * as ui from '@/components/store-update';
import * as api from '@/services/api-client';
import * as busy from '@/services/recording/busy';
import * as service from '@/services/store-update';

jest.mock('expo-constants', () => ({ __esModule: true, default: { expoConfig: { version: '1.3.1', android: { package: 'com.zurilearn.app' } } } }));
jest.mock('expo-router', () => ({ router: {}, useRouter: () => ({}) }));

jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));

let now = Date.UTC(2027, 0, 5);
const realOS = Platform.OS;
const answer = (body: unknown, status = 200) => {
  globalThis.fetch = jest.fn(async () => ({ ok: status < 400, status, json: async () => body })) as any;
};
const ios = (latest: string, minimum = '') => answer({ ios: { latest, minimum }, android: { latest: '', minimum: '' } });

beforeEach(async () => {
  await AsyncStorage.clear();
  Platform.OS = 'ios';
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined as never);
  await relaunch();
});
afterEach(() => {
  Platform.OS = realOS;
  jest.restoreAllMocks();
});

/** Clears what the last test left: nothing newer, nothing refused, and the hour has passed. */
async function relaunch() {
  busy.setRecordingBusy(false);
  now += 2 * 3600_000;
  ios('1.3.1');
  await service.checkStoreVersion();
  now += 2 * 3600_000;
}

it('compares versions by number, and never calls an unreadable one old', () => {
  expect(service.isOlder('1.3.1', '1.4.0')).toBe(true);
  expect(service.isOlder('1.9.0', '1.10.0')).toBe(true);
  expect(service.isOlder('1.4.0', '1.4.0')).toBe(false);
  expect(service.isOlder('1.4.1', '1.4.0')).toBe(false);
  for (const bad of ['', undefined, null, 'soon', '1.4.0-beta', 14]) expect(service.isOlder('1.3.1', bad)).toBe(false);
  expect(service.isOlder(undefined, '1.4.0')).toBe(false);
});

it('offers a newer version, and Update opens Zuri’s own App Store page', async () => {
  ios('1.4.0');
  await render(<ui.StoreUpdateSheet />);
  await act(() => service.checkStoreVersion());
  expect(screen.getByText('A new version of Zuri is ready')).toBeTruthy();
  await fireEvent.press(screen.getByText('Update'));
  expect(Linking.openURL).toHaveBeenCalledWith('itms-apps://apps.apple.com/app/id6846432229');
  expect(service.storePrompt()).toBe('none');
});

it('Later hides it for a day, and a newer version still asks', async () => {
  ios('1.4.0');
  await service.checkStoreVersion();
  service.updateLater();
  now += 23 * 3600_000;
  await service.checkStoreVersion();
  expect(service.storePrompt()).toBe('none');
  ios('1.5.0');
  now += 3600_000;
  await service.checkStoreVersion();
  expect(service.storePrompt()).toBe('offer');
  service.updateLater();
  now += 25 * 3600_000;
  await service.checkStoreVersion();
  expect(service.storePrompt()).toBe('offer');
});

it('a version below the minimum gets only the update page', async () => {
  ios('1.4.0', '1.4.0');
  await service.checkStoreVersion();
  expect(service.storePrompt()).toBe('required');
  service.updateLater();
  expect(service.storePrompt()).toBe('required');
  await render(<ui.UpdateRequiredScreen />);
  expect(screen.queryByText('Later')).toBeNull();
  await fireEvent.press(screen.getByText('Update'));
  expect(Linking.openURL).toHaveBeenCalled();
});

it('never interrupts a recording, and shows once it is saved', async () => {
  ios('1.4.0', '1.4.0');
  busy.setRecordingBusy(true);
  await service.checkStoreVersion();
  expect(service.storePrompt()).toBe('none');
  busy.setRecordingBusy(false);
  expect(service.storePrompt()).toBe('required');
});

it('any request the server refuses with 426 shows the update page; a clean answer lifts it', async () => {
  api.errorForStatus(426);
  expect(service.storePrompt()).toBe('required');
  ios('1.3.1');
  await service.checkStoreVersion();
  expect(service.storePrompt()).toBe('none');
});

it('a server problem, an old server or nonsense shows nothing', async () => {
  for (const set of [() => answer({}, 500), () => answer({}, 404), () => answer({}), () => answer(null), () => ios('soon', 'now'), () => { globalThis.fetch = jest.fn().mockRejectedValue(new Error('offline')) as any; }]) {
    set();
    now += 2 * 3600_000;
    await service.checkStoreVersion();
    expect(service.storePrompt()).toBe('none');
  }
});

it('asks at most once an hour', async () => {
  ios('1.3.1');
  await service.checkStoreVersion();
  await service.checkStoreVersion();
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('on Android follows Android’s own version, with the web page if there is no Play app', async () => {
  Platform.OS = 'android';
  ios('1.4.0', '1.4.0');
  await service.checkStoreVersion();
  expect(service.storePrompt()).toBe('none');
  (Linking.openURL as jest.Mock).mockRejectedValueOnce(new Error('no app'));
  await service.openStore();
  await waitFor(() => expect(Linking.openURL).toHaveBeenLastCalledWith('https://play.google.com/store/apps/details?id=com.zurilearn.app'));
});

it('keeps checking after the phone’s clock is moved back', async () => {
  now -= 30 * 24 * 3600_000;
  ios('1.4.0');
  await service.checkStoreVersion();
  expect(service.storePrompt()).toBe('offer');
});
