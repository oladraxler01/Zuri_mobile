import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView,ActivityIndicator, Platform, type ScrollViewInstance } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { prepareRecorder, releaseMicrophone } from '@/services/recording/background';
import { setRecordingBusy } from '@/services/recording/busy';
import { noteRecordingStarted } from '@/services/companion';
import { useRouter, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Animated, { useSharedValue, useAnimatedStyle, withRepeat, withTiming, Easing } from 'react-native-reanimated';
import {
  useAudioRecorder,
  useAudioRecorderState,
  RecordingPresets,
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  type RecordingOptions,
  type RecordingStatus,
} from 'expo-audio';
import { useZuriFonts } from '@/hooks/use-zuri-fonts';
import { useAcademic, type CourseItem } from '@/context/academic-context';
import { useSession } from '@/context/session-context';
import { useLecturer } from '@/context/lecturer-context';
import { teachingTimetable } from '@/utils/lecturer';
import { useLectures } from '@/context/lectures-context';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { File } from 'expo-file-system';
import { PermissionState } from '@/components/states/state-view';
import { formatClock, formatDuration, upcomingClasses } from '@/utils/time';
import { liveTranscriptionAvailable, useLiveTranscript } from '@/hooks/use-live-transcript';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';
import { makeStyles, useTheme } from '@/theme';

/** Voice-optimised settings from AUDIO_PROCESSING_SPEC.md: 16 kHz mono AAC, 64 kbps. */
const LECTURE_RECORDING: RecordingOptions = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 64000,
  web: { mimeType: 'audio/webm', bitsPerSecond: 64000 },
};

const BAR_COUNT = 28;

type Phase = 'checking' | 'needs-permission' | 'denied' | 'ready' | 'recording' | 'paused' | 'completed' | 'saving' | 'discarding' | 'error';

export default function LectureRecordingScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  // quick=1: the Record button. Starts at once; the course can be chosen now or later.
  const params = useLocalSearchParams<{ courseId?: string; courseCode?: string; courseTitle?: string; quick?: string }>();
  const quick = params.quick === '1';
  const [fontsLoaded] = useZuriFonts();
  const { state } = useAcademic();
  const { role } = useSession();
  const lecturer = useLecturer();
  const isLecturer = role === 'lecturer';
  const courseList: CourseItem[] = isLecturer
    ? lecturer.courses.map((c) => ({ id: c.id, code: c.code, title: c.title, units: 0 }))
    : state.courses;
  const timetable = isLecturer ? teachingTimetable(lecturer.courses) : state.timetable;
  const { saveRecording } = useLectures();

  const { state: academicState } = useAcademic();
  const recordingOptions = useMemo<RecordingOptions>(
    () =>
      academicState.preferences.recordingQuality === 'high'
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
  const live = canGoLive && !academicState.preferences.recordLocked;
  /** The recorder is running in a way that survives a locked phone. */
  const [background, setBackground] = useState(false);

  const [phase, setPhase] = useState<Phase>('checking');
  const [errorMsg, setErrorMsg] = useState('');
  const [levels, setLevels] = useState<number[]>(() => Array(BAR_COUNT).fill(0.08));
  const [finalSeconds, setFinalSeconds] = useState(0);
  const [recordingUri, setRecordingUri] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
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
  const transcriptScroll = useRef<ScrollViewInstance>(null);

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

  // ── Meter → waveform ──
  useEffect(() => {
    if (phase !== 'recording' || live) return;
    const db = recState.metering;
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
    setConfirmLeave(true);
  });

  const requestPermission = async () => {
    const perm = await requestRecordingPermissionsAsync();
    if (perm.granted) setPhase('ready');
    else setPhase(perm.canAskAgain === false ? 'denied' : 'needs-permission');
  };

  /** Time recorded, without pauses. The recorder forgets its own length once something else stops it. */
  const clock = useRef({ since: 0, before: 0 });
  const recordedSeconds = () => (clock.current.before + (clock.current.since ? Date.now() - clock.current.since : 0)) / 1000;

  // The recording ended without our Stop button: the notification's Stop, or the phone's audio system.
  // What was recorded until then is kept, ready to save.
  const stopping = useRef(false);
  useEffect(() => {
    onRecorderStatus.current = (s) => {
      if (!s.isFinished || stopping.current || (phase !== 'recording' && phase !== 'paused')) return;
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
  const paused = phase === 'paused' || interrupted;

  const start = async () => {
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
      clock.current = { since: Date.now(), before: 0 };
      setPhase('recording');
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : 'The microphone could not be started.');
      setPhase('error');
    }
  };

  // Recording a class answers "is it holding?".
  useEffect(() => {
    if (phase === 'recording' && !isLecturer) noteRecordingStarted(state.timetable, params.courseId);
  }, [phase, isLecturer, state.timetable, params.courseId]);

  // Quick record: start as soon as the microphone is allowed.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!quick || phase !== 'ready' || autoStarted.current) return;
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
      const segments = live && lt.interim ? [...lt.segments, { start: finalSeconds, end: finalSeconds, text: lt.interim }] : lt.segments;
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
              liveTranscript: segments,
            }
          : { courseId: course?.id, courseCode, courseTitle, durationSeconds: finalSeconds, recordingUri: recordingUri! }
      );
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

  // Saved: open the lecture, where its progress shows.
  useEffect(() => {
    if (savedId) router.replace(`/lecture/${savedId}` as Href);
  }, [savedId]);

  if (!fontsLoaded) return <View style={styles.container} />;

  // Quick record: pick the course while recording or before saving, or leave it for later.
  const quickCoursePicker =
    quick && courseList.length ? (
      <View style={styles.quickPicker}>
        <Text style={styles.label}>WHICH CLASS IS THIS? (OPTIONAL)</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.courseChips}>
          {[undefined, ...courseList].map((c) => {
            const on = c?.id === course?.id;
            return (
              <Pressable
                key={c?.id ?? 'later'}
                onPress={() => setCourse(c)}
                style={[styles.courseChip, on && styles.courseChipOn]}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={c ? c.code : 'Choose later'}
              >
                <Text style={[styles.courseChipText, on && { color: colors['on-primary'] }]}>{c ? c.code : 'Later'}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
    ) : null;

  const close = () => {
    if (phase === 'saving' || phase === 'discarding') return; // nearly done: the screen moves on by itself
    if (isActive) setConfirmLeave(true);
    else leave();
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>

      <View style={styles.topBar}>
        <Pressable style={styles.closeBtn} onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
          <Ionicons name="chevron-down" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.topBarTitle}>{capital(words.lecture)} Capture</Text>
        <View style={styles.spacer} />
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {phase === 'checking' && null}

        {(phase === 'needs-permission' || phase === 'denied') && (
          <PermissionView denied={phase === 'denied'} onAllow={requestPermission} />
        )}

        {phase === 'error' && (
          <View style={styles.centerBlock}>
            <View style={[styles.bigIcon, { backgroundColor: colors['danger-container'] }]}>
              <Ionicons name="mic-off-outline" size={30} color={colors.danger} />
            </View>
            <Text style={styles.blockTitle}>Recording stopped</Text>
            <Text style={styles.blockText}>{errorMsg}</Text>
            <Pressable style={styles.primaryWide} onPress={() => setPhase('ready')}>
              <Text style={styles.primaryWideText}>Try again</Text>
            </Pressable>
          </View>
        )}

        {phase === 'ready' && (
          <>
            <Text style={styles.label}>RECORDING FOR</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.courseChips}>
              {courseList.map((c) => {
                const on = c.id === course?.id;
                return (
                  <Pressable
                    key={c.id}
                    onPress={() => setCourse(c)}
                    style={[styles.courseChip, on && styles.courseChipOn]}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                  >
                    <Text style={[styles.courseChipText, on && { color: colors['on-primary'] }]}>{c.code}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <Text style={styles.courseHeadline}>{courseTitle}</Text>

            <View style={styles.hubCard}>
              <Text style={styles.timerDisplay}>00:00</Text>
              <Pressable
                onPress={start}
                style={({ pressed }) => [styles.recordBtn, pressed && styles.btnPressed]}
                accessibilityRole="button"
                accessibilityLabel="Start recording"
              >
                <View style={styles.recordDot} />
              </Pressable>
              <Text style={styles.hint}>Tap to start recording</Text>
            </View>

            <Tips background={!live} />
          </>
        )}

        {(phase === 'recording' || phase === 'paused') && (
          <>
            <View style={styles.headerSection}>
              <Text style={styles.courseHeadline}>
                {courseCode}: {courseTitle}
              </Text>
              <View style={styles.statusBadgeRow}>
                <PulseDot paused={paused} />
                <Text style={styles.statusBadgeText}>{paused ? 'Paused' : 'Recording'}</Text>
              </View>
            </View>
            {quickCoursePicker}

            <View style={styles.hubCard}>
              <Text style={styles.timerDisplay}>{formatClock(live ? liveSeconds : recState.durationMillis / 1000)}</Text>

              <View style={styles.waveContainer} accessibilityElementsHidden>
                {levels.map((l, i) => (
                  <View
                    key={i}
                    style={[
                      styles.waveBar,
                      { height: 6 + l * 50, opacity: paused ? 0.3 : 0.35 + (i / BAR_COUNT) * 0.65 },
                    ]}
                  />
                ))}
              </View>

              <View style={styles.controlsRow}>
                <Pressable
                  style={({ pressed }) => [styles.pauseBtn, pressed && styles.btnPressed]}
                  onPress={togglePause}
                  accessibilityRole="button"
                  accessibilityLabel={paused ? 'Resume recording' : 'Pause recording'}
                >
                  <Ionicons name={paused ? 'play' : 'pause'} size={26} color={colors.text} />
                </Pressable>
                <Pressable
                  style={({ pressed }) => [styles.stopBtn, pressed && styles.btnPressed]}
                  onPress={stop}
                  accessibilityRole="button"
                  accessibilityLabel="Stop recording"
                >
                  <Ionicons name="stop" size={20} color={colors['on-primary']} />
                  <Text style={styles.stopBtnText}>Stop</Text>
                </Pressable>
              </View>
            </View>

            {live && (
              <View style={styles.liveCard}>
                <View style={styles.liveHeader}>
                  <Text style={styles.liveLabel}>LIVE TRANSCRIPT</Text>
                  <Text style={styles.liveCount}>{lt.segments.length ? `${lt.segments.reduce((n, x) => n + x.text.split(/\s+/).length, 0)} words` : ''}</Text>
                </View>
                <ScrollView
                  ref={transcriptScroll}
                  style={styles.liveScroll}
                  nestedScrollEnabled
                  onContentSizeChange={() => transcriptScroll.current?.scrollToEnd({ animated: true })}
                >
                  {lt.segments.length === 0 && !lt.interim ? (
                    <Text style={styles.liveEmpty}>
                      {phase === 'paused' ? 'Paused.' : `Listening… words appear here as the ${words.teacher} speaks.`}
                    </Text>
                  ) : (
                    <Text style={styles.liveText}>
                      {lt.segments.slice(-40).map((x) => x.text).join(' ')}
                      {lt.interim ? <Text style={styles.liveInterim}> {lt.interim}</Text> : null}
                    </Text>
                  )}
                </ScrollView>
                {!!lt.warning && <Text style={styles.liveWarning}>{lt.warning}</Text>}
                <Text style={styles.liveWarning}>
                  {lt.missedSeconds > 0
                    ? `Zuri paused for ${formatDuration(lt.missedSeconds)} while you were in another app, and carried on when you came back. Stay on this screen so every word is captured.`
                    : 'Stay on this screen while recording. The screen stays on, and the transcript pauses if you switch apps. To record with your phone locked, turn it on in Settings → Recording.'}
                </Text>
              </View>
            )}

            {!live && !paused && (
              <View style={styles.pausedNote}>
                <Ionicons name={background ? 'lock-closed-outline' : 'phone-portrait-outline'} size={18} color={colors['accent-text']} />
                <Text style={styles.pausedNoteText}>
                  {background
                    ? 'You can lock your phone or use another app. Zuri keeps recording until you stop it.'
                    : 'Stay on this screen while recording. The screen stays on.'}
                </Text>
              </View>
            )}

            {paused && (
              <View style={styles.pausedNote}>
                <Ionicons name="pause-circle-outline" size={18} color={colors['accent-text']} />
                <Text style={styles.pausedNoteText}>
                  {interrupted
                    ? 'A call or another app stopped the microphone. Nothing is being captured until you resume.'
                    : 'Recording is paused. Nothing is being captured until you resume.'}
                </Text>
              </View>
            )}

            <Tips background={background} />
          </>
        )}

        {phase === 'discarding' && (
          <View style={styles.centerBlock} accessibilityLiveRegion="polite">
            <ActivityIndicator size="large" color={colors.text} />
            <Text style={styles.blockTitle}>Discarding…</Text>
          </View>
        )}

        {phase === 'saving' && (
          <View style={styles.centerBlock} accessibilityLiveRegion="polite">
            <ActivityIndicator size="large" color={colors.text} />
            <Text style={styles.blockTitle}>Saving your {words.lecture}…</Text>
            <Text style={styles.blockText}>Keep Zuri open for a moment. {live ? 'Next you’ll see the transcript and notes being made.' : 'Zuri makes the transcript and notes once the recording has uploaded.'}</Text>
          </View>
        )}

        {phase === 'completed' && (
          <View style={styles.centerBlock}>
            <View style={[styles.bigIcon, { backgroundColor: colors['success-container'] }]}>
              <Ionicons name="checkmark" size={32} color={colors.success} />
            </View>
            <Text style={styles.blockTitle}>Recording complete</Text>
            <Text style={styles.blockText}>
              {live
                ? `${formatDuration(finalSeconds)} transcribed${course || !quick ? ` for ${courseCode}` : ''} (${lt.segments.reduce((n, x) => n + x.text.split(/\s+/).length, 0)} words). Save it to get a summary, key points and questions.`
                : `${formatDuration(finalSeconds)} recorded${course || !quick ? ` for ${courseCode}` : ''}. Save it to get a transcript, summary, notes and questions.`}
            </Text>

            {quickCoursePicker}
            <View style={styles.summaryCard}>
              <SummaryRow
                icon="school-outline"
                label={capital(words.course)}
                value={course || !quick ? `${courseCode} · ${courseTitle}` : `Not chosen yet. Choose it later from the ${words.lecture}.`}
              />
              <SummaryRow icon="time-outline" label="Length" value={formatClock(finalSeconds)} />
              <SummaryRow icon="phone-portrait-outline" label="Saved to" value="This phone" />
            </View>

            {!!saveError && <Text style={[styles.blockText, { color: colors.danger }]}>{saveError}</Text>}
            <Pressable style={({ pressed }) => [styles.primaryWide, pressed && styles.btnPressed]} onPress={save}>
              <Ionicons name="cloud-upload-outline" size={18} color={colors['on-primary']} />
              <Text style={styles.primaryWideText}>Save & process</Text>
            </Pressable>
            <Pressable style={({ pressed }) => [styles.secondaryWide, pressed && styles.btnPressed]} onPress={() => setConfirmDiscard(true)}>
              <Text style={styles.secondaryWideText}>Discard</Text>
            </Pressable>
          </View>
        )}
      </ScrollView>

      <ConfirmSheet
        visible={confirmLeave}
        title={phase === 'completed' ? 'Leave without saving?' : 'End this recording?'}
        message={
          phase === 'completed'
            ? 'This recording hasn’t been saved. If you leave now it will be lost.'
            : 'Leaving now discards the recording. Tap Stop first if you want to keep it.'
        }
        confirmLabel="Discard recording"
        cancelLabel={phase === 'completed' ? 'Go back' : 'Keep recording'}
        destructive
        onCancel={() => {
          pendingLeave.current = null;
          setConfirmLeave(false);
        }}
        onConfirm={() => {
          setConfirmLeave(false);
          discard();
        }}
      />
      <ConfirmSheet
        visible={confirmDiscard}
        title="Discard this recording?"
        message="The audio will be deleted and can’t be recovered."
        confirmLabel="Discard"
        destructive
        onCancel={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          // The full discard: stop the mic, delete the audio, switch off the leave guard, then leave.
          discard();
        }}
      />
    </SafeAreaView>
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

// ─── Pieces ───────────────────────────────────────────────────────

function PermissionView({ denied, onAllow }: { denied: boolean; onAllow: () => void }) {
  const words = useSchoolWords();
  return (
    <PermissionState
      icon="mic-outline"
      title="Allow microphone access"
      message={`The microphone is used only while you’re recording a ${words.lecture}. For live text, your phone’s own speech service (Google or Apple) may process the audio online.`}
      deniedMessage="The microphone is turned off for this app. Turn it on in your phone’s settings, then come back."
      denied={denied}
      allowLabel="Allow microphone"
      onAllow={onAllow}
      points={[
        { icon: 'radio-button-on-outline', text: 'Only after you tap record' },
        { icon: 'lock-closed-outline', text: 'Saved on this phone first' },
        { icon: 'trash-outline', text: 'Delete any recording anytime' },
      ]}
    />
  );
}

function SummaryRow({ icon, label, value }: { icon: any; label: string; value: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.summaryRow}>
      <Ionicons name={icon} size={18} color={colors['text-muted']} />
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue} numberOfLines={1}>
        {value}
      </Text>
    </View>
  );
}

function Tips({ background }: { background: boolean }) {
  const words = useSchoolWords();
  const styles = useStyles();
  return (
    <View style={styles.tipsCard}>
      <Text style={styles.tipsTitle}>FOR CLEARER AUDIO</Text>
      {[
        `Sit near the front, close to the ${words.teacher}.`,
        'Place your phone face-up on the desk.',
        ...(background ? [] : [`Keep Zuri open while the ${words.lecture} runs.`]),
      ].map((tip) => (
        <View key={tip} style={styles.tipRow}>
          <View style={styles.tipDot} />
          <Text style={styles.tipText}>{tip}</Text>
        </View>
      ))}
    </View>
  );
}

function PulseDot({ paused }: { paused: boolean }) {
  const styles = useStyles();
  const s = useSharedValue(1);
  useEffect(() => {
    s.value = paused ? withTiming(1) : withRepeat(withTiming(1.35, { duration: 800, easing: Easing.inOut(Easing.quad) }), -1, true);
  }, [paused]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return <Animated.View style={[styles.pulseDot, paused && styles.pulseDotPaused, style]} />;
}

const useStyles = makeStyles((t) => ({
  quickPicker: { alignSelf: 'stretch', marginBottom: t.space[3] },
  liveCard: { marginTop: t.space[4], backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4] , boxShadow: t.shadows.card },
  liveHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: t.space[2] },
  liveLabel: { ...t.type.eyebrow, color: t.colors['text-subtle'] },
  liveCount: { ...t.type.caption, color: t.colors['text-subtle'] },
  liveScroll: { maxHeight: 220 },
  liveEmpty: { ...t.type.footnote, color: t.colors['text-subtle'] },
  liveText: { ...t.type.callout, color: t.colors.text },
  liveInterim: { color: t.colors['text-subtle'] },
  liveWarning: { ...t.type.caption, color: t.colors['accent-text'], marginTop: t.space[2] },
  container: {
    flex: 1,
    backgroundColor: t.colors.surface,
  },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space[5],
  },
  closeBtn: {
    padding: t.space[2],
    marginLeft: -6,
  },
  topBarTitle: { ...t.type.subhead,
    color: t.colors.text,
  },
  spacer: {
    width: 36,
  },
  scrollContent: {
    paddingHorizontal: t.space[5],
    paddingTop: t.space[6],
    paddingBottom: 40,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  label: { ...t.type.eyebrow,
    color: t.colors['text-subtle'],
    marginBottom: t.space[3],
  },
  courseChips: {
    gap: t.space[2],
    paddingBottom: t.space[4],
  },
  courseChip: {
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.full,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2],
    backgroundColor: t.colors['surface-raised'],
  },
  courseChipOn: {
    backgroundColor: t.colors.primary,
    borderColor: t.colors.primary,
  },
  courseChipText: { ...t.type.caption,
    color: t.colors.text,
  },
  headerSection: {
    alignItems: 'center',
    marginBottom: t.space[6],
  },
  courseHeadline: { ...t.type['title-2'],
    color: t.colors.text,
    textAlign: 'center',
    marginBottom: t.space[4],
  },
  statusBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
  },
  pulseDot: {
    width: 10,
    height: 10,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.danger,
  },
  pulseDotPaused: {
    backgroundColor: t.colors['border-strong'],
  },
  statusBadgeText: { ...t.type.footnote,
    color: t.colors['text-muted'],
  },
  hubCard: {
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    paddingVertical: t.space[8],
    paddingHorizontal: t.space[5],
    alignItems: 'center',
    marginBottom: t.space[6],
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.04,
    shadowRadius: 14,
    elevation: 2, boxShadow: t.shadows.card
  },
  timerDisplay: { ...t.type.display,
    color: t.colors.text,
    marginBottom: t.space[6],
    fontVariant: ['tabular-nums'],
  },
  recordBtn: {
    width: 88,
    height: 88,
    borderRadius: t.radius.full,
    borderWidth: 4,
    borderColor: t.colors['danger-container'],
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space[4],
  },
  recordDot: {
    width: 64,
    height: 64,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.danger,
  },
  hint: { ...t.type.footnote,
    color: t.colors['text-subtle'],
  },
  waveContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[1],
    height: 60,
    marginBottom: t.space[6],
  },
  waveBar: {
    width: 4,
    borderRadius: 2,
    backgroundColor: t.colors.primary,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[4],
  },
  pauseBtn: {
    width: 56,
    height: 56,
    borderRadius: t.radius.full,
    backgroundColor: t.colors['surface-sunken'],
    borderWidth: 1,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    height: 56,
    backgroundColor: t.colors['primary-pressed'],
    paddingHorizontal: t.space[8],
    borderRadius: t.radius.md,
  },
  stopBtnText: { ...t.type.subhead,
    color: t.colors['on-primary'],
  },
  btnPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
  pausedNote: {
    flexDirection: 'row',
    gap: t.space[3],
    alignItems: 'center',
    backgroundColor: t.colors.tint,
    borderRadius: t.radius.md,
    padding: t.space[3],
    marginBottom: t.space[5],
  },
  pausedNoteText: { ...t.type.footnote,
    flex: 1,
    color: t.colors['on-tint'],
  },
  tipsCard: {
    backgroundColor: t.colors['surface-sunken'],
    borderRadius: t.radius.md,
    padding: t.space[5],
    borderWidth: 1,
    borderColor: t.colors.border,
    gap: t.space[2],
  },
  tipsTitle: { ...t.type.eyebrow,
    color: t.colors['text-muted'],
    marginBottom: t.space[1],
  },
  tipRow: {
    flexDirection: 'row',
    gap: t.space[3],
    alignItems: 'center',
  },
  tipDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: t.colors.accent,
  },
  tipText: { ...t.type.footnote,
    flex: 1,
    color: t.colors['text-muted'],
  },
  centerBlock: {
    alignItems: 'center',
    paddingTop: t.space[3],
  },
  bigIcon: {
    width: 72,
    height: 72,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space[5],
  },
  blockTitle: { ...t.type['title-1'],
    color: t.colors.text,
    textAlign: 'center',
    marginBottom: t.space[2],
  },
  blockText: { ...t.type.callout,
    color: t.colors['text-muted'],
    textAlign: 'center',
    marginBottom: t.space[5],
  },
  summaryCard: {
    alignSelf: 'stretch',
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2],
    marginBottom: t.space[5],
   boxShadow: t.shadows.card },
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    paddingVertical: t.space[3],
  },
  summaryLabel: { ...t.type.subhead,
    color: t.colors['text-subtle'],
    width: 64,
  },
  summaryValue: { ...t.type.subhead,
    flex: 1,
    color: t.colors.text,
    textAlign: 'right',
  },
  primaryWide: {
    alignSelf: 'stretch',
    height: 54,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[3],
    marginBottom: t.space[3],
  },
  primaryWideText: { ...t.type.subhead,
    color: t.colors['on-primary'],
  },
  secondaryWide: {
    alignSelf: 'stretch',
    height: 54,
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryWideText: { ...t.type.subhead,
    color: t.colors.danger,
  },
}));
