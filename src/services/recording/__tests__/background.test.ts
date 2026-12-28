import { RecordingPresets, setAudioModeAsync } from 'expo-audio';
import { prepareRecorder, releaseMicrophone } from '../background';

jest.mock('expo-audio', () => ({ RecordingPresets: { HIGH_QUALITY: { extension: '.m4a' } }, setAudioModeAsync: jest.fn(async () => {}) }));
const mode = setAudioModeAsync as jest.Mock;
const recorder = () => ({ prepareToRecordAsync: jest.fn(async () => {}) });
beforeEach(() => {
  mode.mockClear();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

it('prepares a recording that survives a locked phone', async () => {
  const r = recorder();
  expect(await prepareRecorder(r)).toBe(true);
  expect(mode).toHaveBeenCalledTimes(1);
  expect(mode).toHaveBeenCalledWith(expect.objectContaining({ allowsRecording: true, allowsBackgroundRecording: true }));
});

it('still records with Zuri open on a build without background recording', async () => {
  const r = recorder();
  r.prepareToRecordAsync.mockRejectedValueOnce(new Error('no service')).mockRejectedValueOnce(new Error('no service'));
  expect(await prepareRecorder(r)).toBe(false);
  expect(mode).toHaveBeenLastCalledWith(expect.objectContaining({ allowsRecording: true, allowsBackgroundRecording: false }));
  expect(r.prepareToRecordAsync).toHaveBeenCalledTimes(3);
});

it('keeps background recording when only the voice format is refused', async () => {
  const r = recorder();
  r.prepareToRecordAsync.mockRejectedValueOnce(new Error('Failed to prepare recorder'));
  expect(await prepareRecorder(r)).toBe(true);
  expect(r.prepareToRecordAsync).toHaveBeenLastCalledWith(RecordingPresets.HIGH_QUALITY);
});

it('fails when the microphone cannot be used at all', async () => {
  const r = recorder();
  r.prepareToRecordAsync.mockRejectedValue(new Error('busy'));
  await expect(prepareRecorder(r)).rejects.toThrow('busy');
});

it('gives the microphone back', async () => {
  await releaseMicrophone();
  expect(mode).toHaveBeenCalledWith(expect.objectContaining({ allowsRecording: false, allowsBackgroundRecording: false }));
});
