import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';
import type { TranscriptSegment } from '@/types/lecture';
import { loadJSON } from '@/utils/storage';
import { finishAudio } from './finish-audio';

/**
 * The lecture being recorded right now, written down as it goes. If the phone closes Zuri before the lecture
 * is saved, the next launch finds this and saves what there is (components/recording/recording-recovery).
 */
const KEY = 'lexi.recording.draft.v1';

export interface RecordingDraft {
  courseId?: string;
  courseCode: string;
  courseTitle: string;
  /** The recorder's file. */
  uri?: string;
  /** Set once the recording was finished and only saving was left. */
  seconds?: number;
  /** With live text: the words so far, and the audio files that are complete. */
  live?: { segments: TranscriptSegment[]; parts: { uri: string; start: number }[]; seconds: number };
}

// One write at a time, in order: a late write must not bring back a draft that was just cleared.
let queue: Promise<unknown> = Promise.resolve();
const inOrder = (fn: () => Promise<unknown>) => (queue = queue.then(fn, fn).catch((e) => console.warn('[recording] draft', e)));

/** What the last run left. Read before this run writes anything, so recording again at once can't replace it. */
let leftBehind: Promise<RecordingDraft | undefined> | null = null;
const readLeftBehind = () => (leftBehind ??= loadJSON<RecordingDraft>(KEY));
/** This run has written its own draft over the old one. */
let ours = false;

export const saveDraft = (d: RecordingDraft) =>
  inOrder(async () => {
    await readLeftBehind();
    ours = true;
    await AsyncStorage.setItem(KEY, JSON.stringify(d));
  });
export const clearDraft = () => inOrder(() => AsyncStorage.removeItem(KEY));
/** The old recording is safe: forget it, but not the one being made right now. */
export const clearRecovered = () =>
  inOrder(async () => {
    if (!ours) await AsyncStorage.removeItem(KEY);
  });

/** For tests: as if Zuri was just opened. */
export function freshLaunch() {
  leftBehind = null;
  ours = false;
}

export interface Recovered {
  courseId?: string;
  courseCode: string;
  courseTitle: string;
  durationSeconds: number;
  recordingUri?: string;
  extraAudioUris?: string[];
  partStarts?: number[];
  liveTranscript?: TranscriptSegment[];
}

const there = (uri: string) => {
  try {
    const f = new File(uri);
    return f.exists && f.size > 0;
  } catch {
    return false;
  }
};

/** What an interrupted recording left behind: the lecture to save, 'lost' when nothing usable is left, or null when there wasn't one. */
export async function interruptedRecording(): Promise<Recovered | 'lost' | null> {
  const d = await readLeftBehind();
  leftBehind = Promise.resolve(undefined); // once per launch
  if (!d) return null;
  const course = { courseId: d.courseId, courseCode: d.courseCode, courseTitle: d.courseTitle };
  if (d.live) {
    const parts = d.live.parts.filter((p) => there(p.uri));
    if (!d.live.segments.length && !parts.length) return d.live.seconds > 60 ? 'lost' : null;
    return {
      ...course,
      durationSeconds: d.live.seconds,
      recordingUri: parts[0]?.uri,
      extraAudioUris: parts.slice(1).map((p) => p.uri),
      partStarts: parts.map((p) => p.start),
      // Nothing heard live: leave the words to Zuri.
      liveTranscript: d.live.segments.length ? d.live.segments : undefined,
    };
  }
  if (!d.uri) return null;
  // Finishing was cut short after the new file replaced the old one.
  const uri = [d.uri, d.uri.replace(/\.aac$/i, '.m4a')].find(there);
  if (!uri) return null; // it was saved: the lecture has the file
  const audio = await finishAudio(uri);
  const seconds = audio.seconds ?? d.seconds;
  // An .m4a that was never closed can't be opened by anything.
  return seconds ? { ...course, durationSeconds: seconds, recordingUri: audio.uri } : 'lost';
}

/** Megabytes free on the phone, or null when it can't tell. */
export function freeMegabytes(): number | null {
  try {
    const free = Paths.availableDiskSpace;
    return typeof free === 'number' && free > 0 ? Math.floor(free / 1_000_000) : null;
  } catch {
    return null;
  }
}
