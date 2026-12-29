import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import type { Lecture } from '@/types/lecture';
import { processLecture, processTranscript, ApiError } from '@/services/lecture-api';
import { loadJSON, saveJSON, STORAGE_KEYS } from '@/utils/storage';
import { deleteClassSession } from '@/services/class-sessions-api';
import { useNetwork } from '@/context/network-context';
import { useAcademic } from '@/context/academic-context';
import { relinkToCourses } from '@/utils/course-links';
import { notifyLectureReady } from '@/services/notifications';
import { onReset } from '@/utils/reset';
import { useKeepTrying } from '@/hooks/use-keep-trying';
import { shouldWait } from '@/services/background-problem';
import { askFlag, isOn, loadFlags } from '@/services/feature-flags';
import { clearRemovals, currentUri, queueRemoval } from '@/services/recording-backup';
import { recordingTranscript } from '@/services/recording-transcript';

const STORAGE_KEY = STORAGE_KEYS.lectures;
/** How often to look whether Zuri has finished a transcript. */
const TRANSCRIPT_POLL_MS = 30_000;

interface NewLecture {
  courseId?: string;
  courseCode: string;
  courseTitle: string;
  durationSeconds: number;
  /** temporary recording file from the recorder (may be missing with live transcription) */
  recordingUri?: string;
  /** transcript written live on the phone */
  liveTranscript?: import('@/types/lecture').TranscriptSegment[];
  /** extra audio files from live transcription restarts */
  extraAudioUris?: string[];
  /** lecture-clock second where each audio file starts ([recordingUri, ...extraAudioUris]) */
  partStarts?: number[];
}

interface LecturesContextType {
  lectures: Lecture[];
  loaded: boolean;
  getLecture: (id: string) => Lecture | undefined;
  /** Save a finished recording (audio moved to permanent storage first), then start processing. Resolves with the new id. */
  saveRecording: (input: NewLecture) => Promise<string>;
  retryProcessing: (id: string) => void;
  updateLecture: (id: string, patch: Partial<Lecture>) => void;
  deleteLecture: (id: string) => void;
  /** Delete the phone's audio of a lecture (its server copy, transcript and notes stay). */
  dropLocalAudio: (id: string) => void;
  /** Add or refresh online classes made on the server (keeps what the student did with them locally). */
  importLectures: (incoming: Lecture[]) => void;
  /** Online classes the student deleted (not brought back by the next refresh). */
  deletedClassSessionIds: () => string[];
}

const LecturesContext = createContext<LecturesContextType | undefined>(undefined);

/**
 * Move the recorder's temp file somewhere permanent (native only), and wait until it's there.
 * A move inside the app's storage is a rename, so it's instant even for an hour of
 * uncompressed live-transcription audio (100+ MB). Copy is only the fallback.
 * Nothing may open the file (player, upload) before this resolves: a half-written
 * file can crash the app.
 */
async function persistAudio(tempUri: string, id: string): Promise<string> {
  if (Platform.OS === 'web') return tempUri; // blob URL; lives until reload
  try {
    const dir = new Directory(Paths.document, 'lectures');
    if (!dir.exists) dir.create({ intermediates: true });
    const source = new File(tempUri);
    if (!source.exists) return tempUri;
    const dest = new File(dir, `${id}${source.extension || '.m4a'}`);
    if (dest.exists) dest.delete();
    try {
      await source.move(dest);
    } catch {
      await source.copy(dest);
    }
    return dest.exists ? dest.uri : tempUri;
  } catch (e) {
    console.warn('Could not move recording to permanent storage', e);
    return tempUri;
  }
}

function deleteAudio(uri?: string) {
  if (!uri || Platform.OS === 'web') return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // already gone
  }
}

/**
 * RecordingSync already keeps this recording on Zuri (for as long as their plan allows), so it isn't sent a second
 * time as a study file: its transcript is made from that copy. One that was sent before this keeps being followed as it was.
 */
export function keptAsRecording(lecture: Lecture): boolean {
  return Platform.OS !== 'web' && isOn('recording') && !lecture.uploaded;
}

export function LecturesProvider({ children }: { children: React.ReactNode }) {
  const [lectures, setLectures] = useState<Lecture[]>([]);
  const [loaded, setLoaded] = useState(false);

  // "Delete all my data" empties this store.
  useEffect(() => onReset(() => {
    lecturesRef.current = []; // at once: the next student's sign-in starts sending straight after this
    setLectures([]);
    deletedSessions.current = [];
    clearRemovals();
  }), []);
  const lecturesRef = useRef<Lecture[]>([]);
  lecturesRef.current = lectures;
  const { isOnline } = useNetwork();
  const { state: academic } = useAcademic();
  const keepAudioRef = useRef(true);
  keepAudioRef.current = academic.preferences.keepAudio !== false;
  const onlineRef = useRef(isOnline);
  onlineRef.current = isOnline;
  /** ids currently uploading/processing, so a lecture never runs twice at once */
  const running = useRef(new Set<string>());

  // Online classes the student deleted (so a refresh doesn't bring them back).
  const deletedSessions = useRef<string[]>([]);
  useEffect(() => {
    loadJSON<string[]>(STORAGE_KEYS.lectures + '.deletedSessions').then((ids) => {
      if (Array.isArray(ids)) deletedSessions.current = ids;
    });
  }, []);

  // Load saved lectures once.
  useEffect(() => {
    loadJSON<Lecture[]>(STORAGE_KEY).then((raw) => {
      if (Array.isArray(raw)) {
        const saved = raw.map((l) =>
          l.audioUri || l.extraAudioUris ? { ...l, audioUri: currentUri(l.audioUri), extraAudioUris: l.extraAudioUris?.map((u) => currentUri(u)!) } : l
        );
        // Anything mid-upload when the app closed resumes automatically.
        setLectures(
          saved.map((l) =>
            // Online classes are processed on the server; OnlineClassSync refreshes them.
            !l.classSessionId && (l.status === 'uploading' || l.status === 'processing') ? { ...l, status: 'waiting', progress: 0 } : l
          )
        );
      }
      setLoaded(true);
    });
  }, []);

  // Save whenever lectures change (after the first load).
  useEffect(() => {
    if (loaded) saveJSON(STORAGE_KEY, lectures);
  }, [lectures, loaded]);

  // Lectures whose course id no longer exists find their course again by code (BUG-017).
  useEffect(() => {
    if (!loaded) return;
    const next = relinkToCourses(lecturesRef.current, academic.courses);
    if (next) setLectures(next);
  }, [loaded, academic.courses]);

  const updateLecture = useCallback((id: string, patch: Partial<Lecture>) => {
    setLectures((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }, []);

  const dropLocalAudio = useCallback(
    (id: string) => {
      const lecture = lecturesRef.current.find((l) => l.id === id);
      if (!lecture) return;
      deleteAudio(lecture.audioUri);
      lecture.extraAudioUris?.forEach(deleteAudio);
      updateLecture(id, { audioUri: undefined, extraAudioUris: undefined, audioPartStarts: undefined });
    },
    [updateLecture]
  );

  /**
   * A recording without live text: once RecordingSync has it on Zuri, ask for the transcript and look
   * again until it is there. Resolves with the lecture and its words, ready for notes; otherwise null.
   */
  const transcribeOnZuri = useCallback(
    async (lecture: Lecture, polling: boolean): Promise<Lecture | null> => {
      const { id } = lecture;
      const fail = (error: string) => updateLecture(id, { status: 'failed', progress: 0, error });
      if (lecture.backup?.state === 'refused') {
        fail(lecture.backup.error ?? 'Zuri couldn’t save this recording.');
        return null;
      }
      if (lecture.backup?.state !== 'synced') {
        updateLecture(id, { status: 'waiting', progress: 0, error: undefined });
        return null;
      }
      updateLecture(id, { status: 'processing', progress: 0, error: undefined });
      const lookAgain = () => {
        setTimeout(() => {
          const latest = lecturesRef.current.find((l) => l.id === id);
          if (latest?.status === 'processing') runRef.current(latest, true);
        }, TRANSCRIPT_POLL_MS);
      };
      try {
        const got = await recordingTranscript(id, !polling);
        if (!lecturesRef.current.some((l) => l.id === id)) return null; // deleted meanwhile
        if (got.status === 'processing') lookAgain();
        else if (got.status === 'failed') fail(got.error);
        else {
          const words = { liveTranscript: got.segments, transcribedByZuri: true };
          updateLecture(id, words);
          return { ...lecture, ...words };
        }
      } catch (e) {
        if (shouldWait(e)) lookAgain();
        else fail(e instanceof Error ? e.message : 'Something went wrong while transcribing.');
      }
      return null;
    },
    [updateLecture]
  );
  /** It has a copy on Zuri now. If the lecture was deleted while that was made, the copy goes too. */
  const onServer = useCallback(
    (id: string, serverId: string) => {
      if (lecturesRef.current.some((l) => l.id === id)) updateLecture(id, { serverId });
      else queueRemoval({ lectureId: id, materialId: serverId });
    },
    [updateLecture]
  );
  const runRef = useRef<(lecture: Lecture, polling?: boolean) => Promise<void>>(async () => {});

  const run = useCallback(
    async (lecture: Lecture, polling = false): Promise<void> => {
      if (lecture.classSessionId) return; // made on the server (online class); nothing to upload
      if (lecture.liveTranscript) {
        if (running.current.has(lecture.id)) return;
        if (!onlineRef.current) {
          updateLecture(lecture.id, { status: 'waiting', progress: 0, error: undefined });
          return;
        }
        running.current.add(lecture.id);
        updateLecture(lecture.id, { status: 'processing', progress: 0, error: undefined });
        try {
          const analysis = await processTranscript(
            {
              segments: lecture.liveTranscript,
              courseCode: lecture.courseCode,
              courseTitle: lecture.courseTitle,
              durationSeconds: lecture.durationSeconds,
              createdAt: lecture.createdAt,
              serverId: lecture.serverId,
              onServerId: (serverId) => onServer(lecture.id, serverId),
            },
            (stage, progress) => updateLecture(lecture.id, { status: stage, progress })
          );
          updateLecture(lecture.id, { status: 'ready', progress: 1, analysis, seenAt: lecture.seenAt });
          if (lecturesRef.current.some((l) => l.id === lecture.id)) notifyLectureReady(lecture, !analysis.notesPending);
          // Preference: delete the audio once processed. Zuri made this transcript, so it has the recording.
          if (lecture.transcribedByZuri && !keepAudioRef.current) dropLocalAudio(lecture.id);
        } catch (e) {
          if (!lecturesRef.current.some((l) => l.id === lecture.id)) return; // deleted meanwhile
          // Keep the transcript readable whatever happened on the server.
          const why = e instanceof Error ? e.message : 'Something went wrong.';
          if (shouldWait(e)) {
            updateLecture(lecture.id, { status: 'waiting', progress: 0, error: why });
          } else {
            updateLecture(lecture.id, {
              status: 'ready',
              progress: 1,
              analysis: {
                source: 'server',
                title: `${lecture.courseCode} lecture`,
                summary: '',
                transcript: lecture.liveTranscript,
                concepts: [],
                questions: [],
                flashcards: [],
                notes: [],
                notesPending: `Your transcript is saved. Notes aren’t ready yet: ${why}`,
              },
            });
            notifyLectureReady(lecture, false);
          }
        } finally {
          running.current.delete(lecture.id);
        }
        return;
      }
      if (!lecture.audioUri && lecture.backup?.state !== 'synced') {
        updateLecture(lecture.id, { status: 'failed', error: 'The recording file is missing.' });
        return;
      }
      if (running.current.has(lecture.id)) return;
      if (!onlineRef.current) {
        updateLecture(lecture.id, { status: 'waiting', progress: 0, error: undefined });
        return;
      }
      running.current.add(lecture.id);
      await loadFlags();
      if (keptAsRecording(lecture)) {
        const next = await transcribeOnZuri(lecture, polling);
        running.current.delete(lecture.id);
        if (next) await run(next);
        return;
      }
      if (!lecture.audioUri) {
        running.current.delete(lecture.id);
        updateLecture(lecture.id, { status: 'failed', error: 'The recording file is missing.' });
        return;
      }
      updateLecture(lecture.id, { status: lecture.uploaded ? 'processing' : 'uploading', progress: 0, error: undefined });
      try {
        const analysis = await processLecture(
          {
            audioUri: lecture.audioUri,
            courseCode: lecture.courseCode,
            courseTitle: lecture.courseTitle,
            durationSeconds: lecture.durationSeconds,
            serverId: lecture.serverId,
            uploaded: lecture.uploaded,
            onServerId: (serverId) => onServer(lecture.id, serverId),
            onUploaded: () => updateLecture(lecture.id, { uploaded: true }),
          },
          (stage, progress) => updateLecture(lecture.id, { status: stage, progress })
        );
        if (lecturesRef.current.some((l) => l.id === lecture.id)) notifyLectureReady(lecture, true);
        // With recordings kept on Zuri, the phone's copy stays until that upload is confirmed
        // (RecordingSync removes it then).
        // Not knowing whether they are kept there means keeping it.
        const unsynced = !keepAudioRef.current && (await askFlag('recording').catch(() => true)) && lecturesRef.current.find((l) => l.id === lecture.id)?.backup?.state !== 'synced';
        if (keepAudioRef.current || unsynced) {
          updateLecture(lecture.id, { status: 'ready', progress: 1, analysis });
        } else {
          // Preference: delete the audio once processed; transcript and notes stay.
          deleteAudio(lecture.audioUri);
          updateLecture(lecture.id, { status: 'ready', progress: 1, analysis, audioUri: undefined });
        }
      } catch (e) {
        if (shouldWait(e)) {
          // Not the recording's fault: it goes again by itself (useKeepTrying).
          updateLecture(lecture.id, { status: 'waiting', progress: 0, error: e.message });
        } else if (e instanceof ApiError && e.kind === 'still-processing') {
          // Uploaded, but the server isn't done yet: keep showing "processing"
          // and check again in a minute (also on next launch).
          updateLecture(lecture.id, { status: 'processing', progress: 1, error: undefined });
          setTimeout(() => {
            const latest = lecturesRef.current.find((l) => l.id === lecture.id);
            if (latest?.status === 'processing') run(latest);
          }, 60_000);
        } else {
          updateLecture(lecture.id, {
            status: 'failed',
            error: e instanceof Error ? e.message : 'Something went wrong while processing.',
          });
        }
      } finally {
        running.current.delete(lecture.id);
      }
    },
    [updateLecture, dropLocalAudio, transcribeOnZuri, onServer]
  );
  runRef.current = run;

  // A recording without live text has reached Zuri (or was refused): carry on with it.
  const arrived = lectures
    .filter((l) => l.status === 'waiting' && !l.liveTranscript && !l.classSessionId && l.backup)
    .map((l) => l.id)
    .join();
  useEffect(() => {
    if (!loaded || !isOnline || !arrived) return;
    const ids = arrived.split(',');
    lecturesRef.current.filter((l) => ids.includes(l.id)).forEach((l) => run(l));
  }, [arrived, isOnline, loaded, run]);

  useKeepTrying(loaded, lectures.some((l) => l.status === 'waiting'), () =>
    lecturesRef.current.filter((l) => l.status === 'waiting').forEach((l) => run(l))
  );

  const saveRecording = useCallback(
    async (input: NewLecture) => {
      const id = `lec_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const audioUri = input.recordingUri ? await persistAudio(input.recordingUri, id) : undefined;
      const extraAudioUris = input.extraAudioUris
        ? await Promise.all(input.extraAudioUris.map((u, i) => persistAudio(u, `${id}-${i + 2}`)))
        : undefined;
      const lecture: Lecture = {
        id,
        courseId: input.courseId,
        courseCode: input.courseCode,
        courseTitle: input.courseTitle,
        createdAt: new Date().toISOString(),
        durationSeconds: input.durationSeconds,
        audioUri,
        liveTranscript: input.liveTranscript,
        extraAudioUris,
        audioPartStarts: input.partStarts,
        status: input.liveTranscript ? 'processing' : 'uploading',
        progress: 0,
      };
      lecturesRef.current = [lecture, ...lecturesRef.current];
      setLectures((prev) => [lecture, ...prev]);
      // The caller forgets its own copy next, so be sure this one is really on the phone.
      await saveJSON(STORAGE_KEY, lecturesRef.current);
      run(lecture);
      return id;
    },
    [run]
  );

  const retryProcessing = useCallback(
    (id: string) => {
      const lecture = lecturesRef.current.find((l) => l.id === id);
      if (lecture) run(lecture);
    },
    [run]
  );

  const deletedClassSessionIds = useCallback(() => deletedSessions.current, []);

  const importLectures = useCallback((incoming: Lecture[]) => {
    if (!incoming.length) return;
    setLectures((prev) => {
      const byId = new Map(prev.map((l) => [l.id, l]));
      let changed = false;
      for (const l of incoming) {
        if (deletedSessions.current.includes(l.classSessionId ?? '')) continue;
        const old = byId.get(l.id);
        // Keep what the student did locally (seen, quiz score, course they filed it under).
        const merged: Lecture = old ? { ...l, seenAt: old.seenAt, quizBest: old.quizBest, courseId: l.courseId ?? old.courseId } : l;
        if (!old || JSON.stringify(old) !== JSON.stringify(merged)) {
          byId.set(l.id, merged);
          changed = true;
        }
      }
      return changed ? [...byId.values()].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) : prev;
    });
  }, []);

  const deleteLecture = useCallback((id: string) => {
    const lecture = lecturesRef.current.find((l) => l.id === id);
    if (lecture?.classSessionId) {
      deletedSessions.current = [...deletedSessions.current, lecture.classSessionId];
      saveJSON(STORAGE_KEYS.lectures + '.deletedSessions', deletedSessions.current);
      deleteClassSession(lecture.classSessionId).catch((e) => console.warn('Could not delete the online class on the server', e));
    } else if (lecture) {
      // Its copies on Zuri go too (RecordingSync sends this, also after being offline).
      queueRemoval({ lectureId: id, materialId: lecture.serverId });
    }
    deleteAudio(lecture?.audioUri);
    lecture?.extraAudioUris?.forEach(deleteAudio);
    setLectures((prev) => prev.filter((l) => l.id !== id));
  }, []);

  const getLecture = useCallback((id: string) => lectures.find((l) => l.id === id), [lectures]);

  return (
    <LecturesContext.Provider
      value={{
        lectures,
        loaded,
        getLecture,
        saveRecording,
        retryProcessing,
        updateLecture,
        deleteLecture,
        dropLocalAudio,
        importLectures,
        deletedClassSessionIds,
      }}
    >
      {children}
    </LecturesContext.Provider>
  );
}

export function useLectures() {
  const context = useContext(LecturesContext);
  if (!context) throw new Error('useLectures must be used within a LecturesProvider');
  return context;
}
