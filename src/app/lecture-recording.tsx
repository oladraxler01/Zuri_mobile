import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View } from 'react-native';
import { prepareRecorder, releaseMicrophone } from '@/services/recording/background';
import { setRecordingBusy } from '@/services/recording/busy';
import { clearDraft, freeMegabytes, saveDraft } from '@/services/recording/draft';
import { finishAudio } from '@/services/recording/finish-audio';
import { noteRecordingStarted } from '@/services/companion';
import { useRouter, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import type { Href } from 'expo-router';
import {
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  type RecordingOptions,
  type RecordingStatus,
} from 'expo-audio';
import { useAcademic, type CourseItem } from '@/context/academic-context';
import { useSession } from '@/context/session-context';
import { useLecturer } from '@/context/lecturer-context';
import { teachingTimetable } from '@/utils/lecturer';
import { useLectures } from '@/context/lectures-context';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { File } from 'expo-file-system';
import { CourseSheet, MicOff, NotSavedYet, ReadyToRecord, RecordingFailed, RecordingNow, Working } from '@/components/recording/recording-layers';
import { TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { formatDuration, upcomingClasses } from '@/utils/time';
import { liveTranscriptionAvailable, useLiveTranscript } from '@/hooks/use-live-transcript';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';
import { BottomSheet, haptics, makeStyles, Text } from '@/theme';

/** Voice-optimised settings from AUDIO_PROCESSING_SPEC.md: 16 kHz mono AAC, 64 kbps. */
const LECTURE_RECORDING: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 64000,
  // Not the cache: the phone may empty that when it runs low on space.
  directory: 'document',
  // Readable up to the last second even if the phone kills Zuri (utils/adts). iPhone keeps its usual file.
  android: { extension: '.aac', outputFormat: 'aac_adts', audioEncoder: 'aac' },
  web: { mimeType: 'audio/webm', bitsPerSecond: 64000 },
};

const BAR_COUNT = 28;
/** Below this a lecture may not fit on the phone (about 30 MB an hour, and room to finish the file). */
const MIN_FREE_MB = 80;
/** This long without a sound at all means the microphone is being kept from Zuri: a quiet room is never that quiet. */
const UNHEARD_MS = 10_000;

type Phase = 'checking' | 'needs-permission' | 'denied' | 'ready' | 'recording' | 'paused' | 'completed' | 'saving' | 'discarding' | 'error';

export default function LectureRecordingScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const router = useRouter();
  const navigation = useNavigation();
  // quick=1: the Record button. Starts at once; the course can be chosen now or later.
  const params = useLocalSearchParams<{ courseId?: string; courseCode?: string; courseTitle?: string; quick?: string }>();
  const quick = params.quick === '1';
  const { state, updatePreferences } = useAcademic();
  const { role } = useSession();
  const lecturer = useLecturer();
  const isLecturer = role === 'lecturer';
  const courseList: CourseItem[] = isLecturer
    ? lecturer.courses.map((c) => ({ id: c.id, code: c.code, title: c.title, units: 0 }))
    : state.courses;
  const timetable = isLecturer ? teachingTimetable(lecturer.courses) : state.timetable;
  const { saveRecording } = useLectures();

  const recordingOptions = useMemo<RecordingOptions>(
    () =>
      state.preferences.recordingQuality === 'high'
        ? { ...LECTURE_RECORDING, sampleRate: 44100, bitRate: 128000, web: { mimeType: 'audio/webm', bitsPerSecond: 128000 } }
        : LECTURE_RECORDING,
    []
  );
  // The hook keeps the first listener it is given, so that one looks up the current handler.
  const onRecorderStatus = useRef<(s: RecordingStatus) => void>(() => {});
  const recorder = useAudioRecorder(recordingOptions, (s) => onRecorderStatus.current(s));
  const recState = useAudioRecorderState(recorder, 200);
  // Live transcription with the phone's speech recognition when available (the transcript
  // appears as the lecturer speaks); otherwise the plain audio recorder above. Speech recognition
  // stops when the phone locks, so "Record with the phone locked" (Settings) picks the recorder.
  const [canGoLive] = useState(() => liveTranscriptionAvailable());
  const live = canGoLive && !state.preferences.recordLocked;
  // The Record button starts at once, except the very first time: then the student picks how to record.
  const [asking, setAsking] = useState(() => canGoLive && state.preferences.recordLocked === undefined);
  /** The recorder is running in a way that survives a locked phone. */
  const [background, setBackground] = useState(false);

  const [phase, setPhase] = useState<Phase>('checking');
  const [errorMsg, setErrorMsg] = useState('');
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.08));
  const [finalSeconds, setFinalSeconds] = useState(0);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [sheet, setSheet] = useSheet<'course' | 'finish' | 'delete'>();
  const [saveError, setSaveError] = useState('');
  const [savedId, setSavedId] = useState<string | null>(null);
  const allowLeave = useRef(false);
  const mounted = useRef(true);
  useEffect(() => () => {
    mounted.current = false;
  }, []);
  const pendingLeave = useRef<any>(null);

  // ── Course selection ──
  const defaultCourse = useMemo<CourseItem | undefined>(() => {
    const byParam =
      courseList.find((c) => c.id === params.courseId) ??
      courseList.find((c) => c.code.toLowerCase() === params.courseCode?.toLowerCase());
    if (byParam) return byParam;
    const next = upcomingClasses(timetable)[0];
    if (quick) {
      // Only a class that's on now (or starts within 15 minutes); otherwise sort it later.
      const soon = next && (next.inProgress || next.start.getTime() - Date.now() < 15 * 60 * 1000);
      return soon ? courseList.find((c) => c.id === next.slot.courseId) : undefined;
    }
    return courseList.find((c) => c.id === next?.slot.courseId) ?? courseList[0];
  }, []);
  const [course, setCourse] = useState<CourseItem | undefined>(defaultCourse);
  const courseCode = course?.code ?? params.courseCode ?? (quick ? 'Unsorted' : capital(words.lecture));
  const courseTitle = course?.title ?? params.courseTitle ?? (quick ? 'Quick recording' : `Untitled ${words.course}`);
  const vocabulary = useMemo(() => [courseCode, ...courseTitle.split(/[\s&,]+/).filter((w) => w.length > 3)], [courseCode, courseTitle]);
  const lt = useLiveTranscript({ contextualStrings: vocabulary });
  const [liveSeconds, setLiveSeconds] = useState(0);

  // Live mode: tick the clock and the waveform from the recognizer's volume.
  useEffect(() => {
    if (!live || phase !== 'recording') return;
    const t = setInterval(() => {
      setLiveSeconds(lt.elapsed());
      setLevels((prev) => [...prev.slice(1), Math.max(0.06, lt.level || 0.06)]);
    }, 250);
    return () => clearInterval(t);
  }, [live, phase, lt]);

  // Keep the screen on, unless the recording carries on with the phone locked.
  const keepAwake = (phase === 'recording' || phase === 'paused') && !background;
  useEffect(() => {
    if (!keepAwake) return;
    activateKeepAwakeAsync('lecture-recording').catch(() => {});
    return () => {
      try {
        deactivateKeepAwake('lecture-recording');
      } catch {
        // not active
      }
    };
  }, [keepAwake]);

  // A problem the recognizer can't recover from (e.g. permission refused).
  useEffect(() => {
    if (live && lt.fatal && (phase === 'recording' || phase === 'paused')) {
      // What was said until then is kept, as if they had finished.
      if (lt.segments.length || lt.audioParts.length) {
        stop();
        return;
      }
      setErrorMsg(lt.fatal);
      setPhase('error');
    }
  }, [live, lt.fatal, phase]);

  // ── Permission check on open ──
  useEffect(() => {
    (async () => {
      try {
        const perm = await getRecordingPermissionsAsync();
        if (perm.granted) setPhase('ready');
        else if (perm.canAskAgain === false) setPhase('denied');
        else setPhase('needs-permission');
      } catch {
        setPhase('needs-permission');
      }
    })();
  }, []);

  /** The microphone runs but only gives silence, e.g. during a phone call on Android. */
  const [unheard, setUnheard] = useState(false);
  const heardAt = useRef(0);

  // Quiet while paused doesn't count. (Before the meter below, which reads it.)
  useEffect(() => {
    if (phase === 'recording') heardAt.current = Date.now();
  }, [phase]);

  // ── Meter → waveform ──
  useEffect(() => {
    if (phase !== 'recording' || live) return;
    const db = recState.metering;
    if (typeof db !== 'number' || db > -115) heardAt.current = Date.now();
    setUnheard(Date.now() - heardAt.current > UNHEARD_MS);
    // dB is roughly -60 (silence) … 0 (loud). Fall back to gentle motion if unavailable.
    const level =
      typeof db === 'number' ? Math.max(0.06, Math.min(1, (db + 60) / 60)) : 0.25 + Math.random() * 0.5;
    setLevels((prev) => [...prev.slice(1), level]);
  }, [recState.durationMillis]);

  // ── Block accidental exits while recording ──
  const isActive = phase === 'recording' || phase === 'paused' || phase === 'completed';
  // App updates wait until the recording is saved or discarded.
  useEffect(() => {
    setRecordingBusy(isActive || phase === 'saving' || phase === 'discarding');
  }, [isActive, phase]);
  useEffect(() => () => setRecordingBusy(false), []);
  usePreventRemove(isActive, ({ data }) => {
    if (allowLeave.current) {
      navigation.dispatch(data.action);
      return;
    }
    pendingLeave.current = data.action;
    setSheet('delete');
  });

  const requestPermission = async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (perm.granted) setPhase('ready');
    else setPhase(perm.canAskAgain === false ? 'denied' : 'needs-permission');
  };

  /** Time recorded, without pauses. The recorder forgets its own length once something else stops it. */
  const clock = useRef({ since: 0, before: 0 });
  const recordedSeconds = () => (clock.current.before + (clock.current.since ? Date.now() - clock.current.since : 0)) / 1000;

  // The recording ended without our Finish button: the notification's Stop, or the phone's audio system.
  // What was recorded until then is saved, as if the student had finished it.
  const stopping = useRef(false);
  useEffect(() => {
    onRecorderStatus.current = (s) => {
      if (!s.isFinished || stopping.current || (phase !== 'recording' && phase !== 'paused')) return;
      setSheet(null);
      if (s.url) {
        setFinalSeconds(recordedSeconds());
        setRecordingUri(s.url);
        setPhase('completed');
        releaseMicrophone();
      } else {
        stop();
      }
    };
  });

  // iPhone stops the recorder for a phone call or Siri, and doesn't always start it again afterwards.
  // Say so instead of showing "Recording" over a microphone that is off.
  const [interrupted, setInterrupted] = useState(false);
  const silent = !live && phase === 'recording' && !recState.isRecording;
  useEffect(() => {
    if (!silent) return setInterrupted(false);
    // The state on screen is a moment behind the recorder, so give it time before saying anything.
    const t = setTimeout(() => setInterrupted(!recorder.getStatus().isRecording), 1500);
    return () => clearTimeout(t);
  }, [silent, recorder]);

  // Buzz when the microphone goes quiet on us: the student may be looking at the board.
  const trouble = interrupted || unheard;
  useEffect(() => {
    if (trouble) haptics.warning();
  }, [trouble]);

  const start = async () => {
    // Starting with the choice as it stood is an answer too.
    if (asking) updatePreferences({ recordLocked: !live });
    setAsking(false);
    const free = freeMegabytes();
    if (free !== null && free < MIN_FREE_MB) {
      setErrorMsg(`Your phone is almost full (${free} MB left), so the recording may not fit. Free up some space, then try again.`);
      setPhase('error');
      return;
    }
    if (live) {
      try {
        const ok = await lt.start();
        if (!ok) {
          setErrorMsg('Zuri needs the microphone and speech recognition to transcribe. Allow them in Settings and try again.');
          setPhase('error');
          return;
        }
        setLiveSeconds(0);
        setPhase('recording');
      } catch (e) {
        setErrorMsg(e instanceof Error ? e.message : 'Live transcription could not be started.');
        setPhase('error');
      }
      return;
    }
    try {
      setBackground(await prepareRecorder(recorder));
      recorder.record();
      heardAt.current = Date.now();
      clock.current = { since: Date.now(), before: 0 };
      setPhase('recording');
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'The microphone could not be started.');
      setPhase('error');
    }
  };

  // Write the recording down as it goes, so nothing is lost if the phone closes Zuri.
  const partCount = lt.audioParts.length;
  const wordCount = lt.segments.length;
  useEffect(() => {
    if (Platform.OS === 'web' || (phase !== 'recording' && phase !== 'paused' && phase !== 'completed')) return;
    const about = { courseId: course?.id, courseCode, courseTitle };
    if (live) saveDraft({ ...about, live: { segments: lt.segments, parts: lt.audioParts, seconds: lt.elapsed() } });
    else if (phase === 'completed') saveDraft({ ...about, uri: recordingUri ?? undefined, seconds: finalSeconds });
    else saveDraft({ ...about, uri: recorder.uri ?? undefined });
  }, [phase, live, course?.id, wordCount, partCount, recordingUri]);

  // Recording a class answers "is it holding?".
  useEffect(() => {
    if (phase === 'recording' && !isLecturer) noteRecordingStarted(state.timetable, params.courseId);
  }, [phase, isLecturer, state.timetable, params.courseId]);

  // Quick record: start as soon as the microphone is allowed.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!quick || asking || phase !== 'ready' || autoStarted.current) return;
    autoStarted.current = true;
    start();
  }, [quick, phase]);

  const togglePause = () => {
    if (live) {
      if (phase === 'recording') {
        lt.pause();
        setPhase('paused');
      } else if (phase === 'paused') {
        lt.resume();
        setPhase('recording');
      }
      return;
    }
    if (interrupted) {
      recorder.record();
    } else if (phase === 'recording') {
      recorder.pause();
      clock.current = { since: 0, before: recordedSeconds() * 1000 };
      setPhase('paused');
    } else if (phase === 'paused') {
      recorder.record();
      clock.current.since = Date.now();
      setPhase('recording');
    }
  };

  const stop = async () => {
    if (live) {
      await lt.stop();
      setFinalSeconds(lt.elapsed());
      setPhase('completed');
      return;
    }
    // Straight from the recorder: the state on screen can be old just after unlocking the phone.
    const seconds = recorder.getStatus().durationMillis / 1000 || recordedSeconds();
    stopping.current = true;
    try {
      await recorder.stop();
      await releaseMicrophone();
      setFinalSeconds(seconds);
      setRecordingUri(recorder.uri);
      setPhase('completed');
    } catch (e) {
      if (recorder.uri?.endsWith('.aac')) {
        // The recorder didn't close cleanly, but this kind of file is good up to the last moment.
        console.warn('[recording] stopped with an error, keeping the file', e);
        releaseMicrophone();
        setFinalSeconds(seconds);
        setRecordingUri(recorder.uri);
        setPhase('completed');
        return;
      }
      setErrorMsg(e instanceof Error ? e.message : 'The recording could not be saved.');
      setPhase('error');
    } finally {
      stopping.current = false;
    }
  };

  const leave = () => {
    allowLeave.current = true;
    const pending = pendingLeave.current;
    pendingLeave.current = null;
    try {
      if (pending) navigation.dispatch(pending);
      else if (router.canDismiss()) router.dismiss();
      else if (router.canGoBack()) router.back();
      else router.replace('/(tabs)' as Href);
    } catch (e) {
      console.warn('[recording] leave failed, going Home', e);
      router.replace('/(tabs)' as Href);
    }
    // Safety net: if this screen is somehow still showing a moment later, go Home
    // rather than leave the student on a blank screen.
    setTimeout(() => {
      if (mounted.current) router.replace('/(tabs)' as Href);
    }, 1500);
  };

  /**
   * Discard: stop the microphone, delete the audio (the sheet promised that), then leave.
   * Shows "Discarding…" because stopping live transcription can take a few seconds, and
   * nothing here may throw: whatever fails, the student still gets out of the screen.
   */
  const discard = async () => {
    if (phase === 'saving' || phase === 'discarding') return;
    const wasRunning = phase === 'recording' || phase === 'paused';
    setPhase('discarding');
    allowLeave.current = true;
    // Let 'discarding' draw first: it switches off the leave guard, so leaving below
    // isn't intercepted half-way (that could leave a blank screen).
    await new Promise((res) => setTimeout(res, 80));
    const files: (string | null | undefined)[] = [];
    try {
      if (live) {
        await lt.stop();
        files.push(...lt.audioFiles());
      } else {
        if (wasRunning) await recorder.stop().catch(() => {});
        await releaseMicrophone();
        files.push(recordingUri, recorder.uri);
      }
    } catch (e) {
      console.warn('[recording] discard: could not stop cleanly', e);
    }
    deleteFiles(files);
    await clearDraft();
    leave();
  };

  /**
   * Save & process. Shows "Saving your lecture" first, waits until the audio is safely
   * moved into permanent storage, and only then opens the lecture (which plays and uploads
   * that file). The leave-guard is off while saving ('saving' isn't an active phase), so
   * switching to the lecture page can't be blocked half-way.
   */
  const save = async () => {
    if (phase === 'saving') return;
    if (!live && !recordingUri) return;
    setSaveError('');
    setPhase('saving');
    allowLeave.current = true;
    // Let the saving screen draw before the file work starts.
    await new Promise((r) => setTimeout(r, 60));
    try {
      const words = live && lt.interim ? [...lt.segments, { start: finalSeconds, end: finalSeconds, text: lt.interim }] : lt.segments;
      const audio = live ? null : await finishAudio(recordingUri!);
      if (audio && audio.uri !== recordingUri) setRecordingUri(audio.uri);
      const id = await saveRecording(
        live
          ? {
              courseId: course?.id,
              courseCode,
              courseTitle,
              durationSeconds: finalSeconds,
              recordingUri: lt.audioUris[0],
              extraAudioUris: lt.audioUris.slice(1),
              partStarts: lt.audioParts.map((p) => p.start),
              // Nothing heard live, but there is sound: Zuri writes it out from that.
              liveTranscript: words.length || !lt.audioUris.length ? words : undefined,
            }
          : { courseId: course?.id, courseCode, courseTitle, durationSeconds: finalSeconds, recordingUri: audio!.uri }
      );
      await clearDraft();
      setSavedId(id);
    } catch (e) {
      console.warn('[recording] save failed', e);
      allowLeave.current = false;
      setSaveError(
        `Your recording is still here, but it couldn’t be saved${e instanceof Error && e.message ? ` (${e.message})` : ''}. Try again.`
      );
      setPhase('completed');
    }
  };

  // Finish means save: no second button to find. If saving fails, the student decides.
  useEffect(() => {
    if (phase === 'completed' && !saveError) save();
  }, [phase]);

  // Saved: open the lecture, where its progress shows.
  useEffect(() => {
    if (savedId) router.replace(`/lecture/${savedId}` as Href);
  }, [savedId]);

  const close = () => {
    if (isActive) setSheet('delete');
    else leave();
  };
  const cancelLeave = () => {
    pendingLeave.current = null;
    setSheet(null);
  };
  const courseName = course || !quick ? courseCode : capital(words.lecture);
  const pickCourse = courseList.length ? () => setSheet('course') : undefined;

  return (
    <View style={styles.container}>
      {(phase === 'needs-permission' || phase === 'denied') && <MicOff denied={phase === 'denied'} onAllow={requestPermission} onClose={close} />}
      {phase === 'error' && <RecordingFailed message={errorMsg} onRetry={() => (quick ? start() : setPhase('ready'))} onClose={close} />}
      {phase === 'ready' && (!quick || asking) && <ReadyToRecord code={courseCode} title={courseTitle} live={live} onLive={canGoLive ? (on) => updatePreferences({ recordLocked: !on }) : undefined} onStart={start} onClose={close} onCourse={pickCourse} />}
      {(phase === 'recording' || phase === 'paused') && (
        <RecordingNow
          code={courseName}
          seconds={live ? liveSeconds : recState.durationMillis / 1000}
          paused={phase === 'paused' || interrupted}
          interrupted={interrupted}
          unheard={unheard}
          background={background}
          levels={levels}
          live={live ? { text: lt.segments.slice(-40).map((x) => x.text).join(' '), interim: lt.interim, warning: lt.warning, missedSeconds: lt.missedSeconds } : undefined}
          onPause={togglePause}
          onFinish={() => setSheet('finish')}
          onCourse={pickCourse}
        />
      )}
      {phase === 'discarding' && <Working title="Deleting…" />}
      {(phase === 'saving' || (phase === 'completed' && !saveError)) && <Working title={`Saving your ${words.lecture}…`} note="Keep Zuri open for a moment." />}
      {phase === 'completed' && !!saveError && <NotSavedYet message={saveError} onSave={save} onDelete={() => setSheet('delete')} />}

      <CourseSheet visible={sheet === 'course'} courses={courseList} current={course?.id} onPick={setCourse} onClose={() => setSheet(null)} />
      <BottomSheet
        visible={sheet === 'finish'}
        onDismiss={() => setSheet(null)}
        title="Finish this recording?"
        primary={{
          label: 'Finish and make notes',
          onPress: () => {
            setSheet(null);
            stop();
          },
        }}
        secondary={{ label: 'Keep recording', onPress: () => setSheet(null) }}
      >
        <Text>{`${formatDuration(live ? liveSeconds : recState.durationMillis / 1000)}${course ? ` of ${course.code}` : ''}.`}</Text>
        <TextLink tone="danger" label="Delete recording" onPress={() => setSheet('delete')} />
      </BottomSheet>
      <ConfirmSheet
        visible={sheet === 'delete'}
        title="Delete this recording?"
        message="You can’t get it back."
        confirmLabel="Delete"
        cancelLabel={phase === 'completed' ? 'Keep it' : 'Keep recording'}
        destructive
        onCancel={cancelLeave}
        onConfirm={() => {
          setSheet(null);
          // The full discard: stop the mic, delete the audio, switch off the leave guard, then leave.
          discard();
        }}
      />
    </View>
  );
}

/** Delete recordings the student threw away. Native only; a file that's already gone is fine. */
function deleteFiles(uris: (string | null | undefined)[]) {
  if (Platform.OS === 'web') return;
  for (const uri of new Set(uris.filter((u): u is string => !!u))) {
    try {
      const f = new File(uri);
      if (f.exists) f.delete();
    } catch {
      // already gone, or the recorder still holds it; the OS clears the cache later
    }
  }
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
}));
