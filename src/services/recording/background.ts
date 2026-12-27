import { RecordingPresets, setAudioModeAsync, type AudioRecorder } from 'expo-audio';

/**
 * Get the recorder ready to keep going with the phone locked or another app open.
 *
 * That needs a build with expo-audio's `enableBackgroundRecording` (app.json, since 1.4.0):
 * a microphone foreground service on Android, the `audio` background mode on iPhone. On a build
 * without it Android refuses to prepare the recorder at all, so we then prepare it again for
 * recording with Zuri open: a lecture that must stay on screen beats no lecture.
 *
 * It has to run while Zuri is on screen. Android 14 and later don't let an app start using
 * the microphone from the background, which is also why a lecture is one unbroken recording and
 * not a run of short files (see docs/spikes/RECORDING_SPIKE.md).
 *
 * Resolves with whether the recording survives a locked phone.
 */
export async function prepareRecorder(recorder: Pick<AudioRecorder, 'prepareToRecordAsync'>): Promise<boolean> {
  try {
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, allowsBackgroundRecording: true });
    await prepare(recorder);
    return true;
  } catch (e) {
    console.warn('[recording] no background recording in this build, recording with the app open', e);
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true, allowsBackgroundRecording: false });
    await prepare(recorder);
    return false;
  }
}

async function prepare(recorder: Pick<AudioRecorder, 'prepareToRecordAsync'>) {
  try {
    await recorder.prepareToRecordAsync();
  } catch (e) {
    // Some iPhones refuse the 16 kHz / 64 kbps voice format ("Failed to prepare recorder").
    // Retry once with Expo's standard high-quality preset, which iOS always accepts.
    console.warn('[recording] voice format refused, retrying with HIGH_QUALITY', e);
    await recorder.prepareToRecordAsync(RecordingPresets.HIGH_QUALITY);
  }
}

/** Give the microphone back: nothing may keep recording once the lecture is stopped. */
export const releaseMicrophone = () =>
  setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true, allowsBackgroundRecording: false }).catch(() => {});
