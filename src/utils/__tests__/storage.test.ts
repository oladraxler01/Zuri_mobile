/** What a student made is never lost to a failed read, a killed app or a full phone. */
import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadJSON, onSaveFailed, removeSavedFiles, saveJSON, STORAGE_KEYS } from '../storage';
import { disk, emptyDisk, trouble } from '../../__tests__/helpers/files';

const KEY = STORAGE_KEYS.lectures;
const at = (ext: string) => `file:///doc/store/${KEY}.${ext}`;

beforeEach(async () => {
  emptyDisk();
  await AsyncStorage.clear();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('gives back 6 MB of lectures, three times what one Android row can return', async () => {
  const big = Array.from({ length: 30 }, (_, i) => ({ id: `lec_${i}`, words: 'x'.repeat(200_000) }));
  expect(await saveJSON(KEY, big)).toBe(true);
  expect(await loadJSON(KEY)).toEqual(big);
  expect(await AsyncStorage.getItem(KEY)).toBeNull();
});

it('finds what an older version saved, and moves it', async () => {
  await AsyncStorage.setItem(KEY, '[{"id":"old"}]');
  expect(await loadJSON(KEY)).toEqual([{ id: 'old' }]);
  await saveJSON(KEY, [{ id: 'old' }, { id: 'new' }]);
  expect(await AsyncStorage.getItem(KEY)).toBeNull();
  expect(await loadJSON(KEY)).toHaveLength(2);
});

it('a row Android can no longer read is left alone, not replaced by an empty list', async () => {
  await AsyncStorage.setItem(KEY, '[{"id":"precious"}]');
  jest.spyOn(AsyncStorage, 'getItem').mockRejectedValueOnce(new Error('Row too big to fit into CursorWindow'));
  expect(await loadJSON(KEY)).toBeUndefined();
  await saveJSON(KEY, []);
  expect(await AsyncStorage.getItem(KEY)).toBe('[{"id":"precious"}]');
});

it('a damaged file is put aside, so the next save can’t wipe it', async () => {
  await saveJSON(KEY, [1]);
  disk.set(at('json'), '[{"id":"lec_1","tit');
  expect(await loadJSON(KEY)).toBeUndefined();
  await saveJSON(KEY, []);
  expect(disk.get(at('damaged'))).toBe('[{"id":"lec_1","tit');
});

it('killed between removing the old file and renaming the new one: the new one is used', async () => {
  await saveJSON(KEY, [1]);
  disk.delete(at('json'));
  disk.set(at('tmp'), '[1,2]');
  expect(await loadJSON(KEY)).toEqual([1, 2]);
});

it('killed half-way through writing: the last good one is used', async () => {
  await saveJSON(KEY, [1]);
  disk.set(at('tmp'), '[1,2');
  expect(await loadJSON(KEY)).toEqual([1]);
});

it('many saves at once end with the last one', async () => {
  const all = Array.from({ length: 50 }, (_, i) => saveJSON(KEY, i));
  await Promise.all(all);
  expect(await loadJSON(KEY)).toBe(49);
});

it('a full phone: says so, and keeps the last good one', async () => {
  const told = jest.fn();
  const off = onSaveFailed(told);
  await saveJSON(KEY, ['kept']);
  trouble.full = true;
  expect(await saveJSON(KEY, ['kept', 'new'])).toBe(false);
  expect(told).toHaveBeenCalledTimes(1);
  expect(await loadJSON(KEY)).toEqual(['kept']);
  off();
});

it('deleting everything also stops a save that was on its way', async () => {
  saveJSON(KEY, ['mine']);
  await removeSavedFiles();
  await new Promise((r) => setTimeout(r, 10));
  expect([...disk.keys()]).toEqual([]);
});
