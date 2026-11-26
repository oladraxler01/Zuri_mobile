import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import type { TranscriptSegment } from '@/types/lecture';

/**
 * Live lecture transcription with the phone's own speech recognition
 * (Google on Android, Apple on iPhone): words appear as the lecturer speaks.
 *
 * - Lectures are long, but recognizers stop after a pause (always on Android 12
 *   and below). While the student is still recording we restart straight away,
 *   so the transcript keeps going.
 * - Nigerian English (en-NG) first; if the phone doesn't have it, US English.
 * - Where the phone supports it (Android 13+, iPhone) the audio is saved too;
 *   each restart writes a new audio file, all of which are kept, with the
 *   lecture time each one starts at (audioParts), so playback can follow the clock.
 * - Android stops speech recognition when the app leaves the screen. Instead of
 *   retrying in the background (which can freeze the app), we pause while the
 *   student is away and carry on when they come back; `away` tells the screen.
 * - Failed restarts back off (0.3 s doubling to 5 s) instead of looping.
 */

export interface AudioPart {
  uri: string;
  /** Seconds on the lecture clock where this file starts. */
  start: number;
}

export function liveTranscriptionAvailable(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    return ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

const RESTARTABLE = new Set(['no-speech', 'speech-timeout', 'nomatch', 'busy', 'client', 'interrupted', 'network']);

export function useLiveTranscript(opts: { contextualStrings?: string[] } = {}) {
  const [segments, setSegments] = useState<TranscriptSegment[]>([]);
  const [interim, setInterim] = useState('');
  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);
  const [warning, setWarning] = useState('');
  const [fatal, setFatal] = useState('');
  const [audioParts, setAudioParts] = useState<AudioPart[]>([]);
  const audioRef = useRef<string[]>([]); // the parts' files, readable right after stop()
  const [away, setAway] = useState(false);
  /** Seconds missed while the student was in another app (last time), for a notice. */
  const [missedSeconds, setMissedSeconds] = useState(0);

  const wanted = useRef(false); // the student is recording (not paused or stopped)
  const lang = useRef('en-NG');
  const startedAt = useRef(0); // when the lecture started (ms), for segment times
  const pausedMs = useRef(0); // total paused time, so times stay on the lecture clock
  const pausedAt = useRef(0);
  const segStart = useRef<number | null>(null);
  const restartTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopResolve = useRef<(() => void) | null>(null);
  const active = useRef(false); // a recognition session is running (between 'start' and 'end')
  const failures = useRef(0); // restarts in a row that didn't get going
  const sessionStart = useRef(0); // lecture-clock second the current session started
  const awayAt = useRef(0); // when the app left the screen mid-recording (ms)

  const clock = () => (Date.now() - startedAt.current - pausedMs.current) / 1000;

  const begin = useCallback(() => {
    const persist = (() => {
      try {
        return ExpoSpeechRecognitionModule.supportsRecording();
      } catch {
        return false;
      }
    })();
    ExpoSpeechRecognitionModule.start({
      lang: lang.current,
      interimResults: true,
      continuous: true,
      addsPunctuation: true,
      maxAlternatives: 1,
      contextualStrings: opts.contextualStrings?.slice(0, 100),
      iosTaskHint: 'dictation',
      volumeChangeEventOptions: { enabled: true, intervalMillis: 250 },
      recordingOptions: persist ? { persist: true, outputFileName: `lecture-${Date.now()}.wav` } : undefined,
      androidIntentOptions: {
        // Don't stop after a short pause: lecturers pause to write on the board.
        EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS: 10000,
        EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS: 10000,
      },
    });
  }, [opts.contextualStrings]);

  const scheduleRestart = useCallback(
    (base = 150) => {
      if (!wanted.current || awayAt.current) return;
      const delay = Math.min(5000, base * 2 ** Math.min(failures.current, 5));
      failures.current += 1;
      if (restartTimer.current) clearTimeout(restartTimer.current);
      restartTimer.current = setTimeout(() => {
        if (!wanted.current) return;
        try {
          begin();
        } catch {
          scheduleRestart(1000);
        }
      }, delay);
    },
    [begin]
  );

  useSpeechRecognitionEvent('start', () => {
    active.current = true;
    sessionStart.current = startedAt.current ? Math.max(0, clock()) : 0;
    setListening(true);
  });
  useSpeechRecognitionEvent('volumechange', (e) => setLevel(Math.max(0, Math.min(1, (e.value + 2) / 12))));
  useSpeechRecognitionEvent('audioend', (e) => {
    const uri = e.uri;
    if (!uri) return;
    if (!audioRef.current.includes(uri)) audioRef.current = [...audioRef.current, uri];
    const start = Math.round(sessionStart.current * 10) / 10;
    setAudioParts((prev) => (prev.some((p) => p.uri === uri) ? prev : [...prev, { uri, start }]));
  });
  useSpeechRecognitionEvent('result', (e) => {
    const text = e.results[0]?.transcript?.trim() ?? '';
    failures.current = 0;
    if (segStart.current === null) segStart.current = Math.max(0, clock() - 2);
    if (!e.isFinal) {
      setInterim(text);
      return;
    }
    setInterim('');
    if (text) {
      const start = segStart.current ?? clock();
      setSegments((prev) => [...prev, { start: Math.round(start * 10) / 10, end: Math.round(clock() * 10) / 10, text }]);
    }
    segStart.current = null;
    setWarning('');
  });
  useSpeechRecognitionEvent('error', (e) => {
    if (e.error === 'language-not-supported' && lang.current !== 'en-US') {
      lang.current = 'en-US';
      scheduleRestart(100);
      return;
    }
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      wanted.current = false;
      setFatal('Zuri needs permission to use speech recognition. Allow it in Settings and try again.');
      return;
    }
    if (e.error === 'network') setWarning('No connection: the live transcript will continue when you’re back online.');
    if (e.error === 'aborted') return;
    // 'end' follows most errors and restarts from there; restart here only if no session is running.
    if (!active.current && (RESTARTABLE.has(e.error) || wanted.current)) scheduleRestart(e.error === 'network' ? 3000 : 300);
  });
  useSpeechRecognitionEvent('end', () => {
    active.current = false;
    setListening(false);
    setInterim('');
    if (wanted.current) {
      scheduleRestart();
    } else if (stopResolve.current) {
      stopResolve.current();
      stopResolve.current = null;
    }
  });

  useEffect(
    () => () => {
      const running = wanted.current || active.current;
      wanted.current = false;
      if (restartTimer.current) clearTimeout(restartTimer.current);
      // Only abort a session that's still running: aborting an idle recognizer (after
      // Stop, when the screen closes to open the saved lecture) can crash some Android phones.
      if (!running) return;
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // already stopped
      }
    },
    []
  );

  // Leaving the app: pause the transcript (Android can't listen in the background) and
  // carry on when the student comes back. The lecture clock skips the time away.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') {
        if (!wanted.current || awayAt.current) return;
        awayAt.current = Date.now();
        setAway(true);
        if (restartTimer.current) clearTimeout(restartTimer.current);
        try {
          ExpoSpeechRecognitionModule.stop();
        } catch {
          // not running
        }
        return;
      }
      if (!awayAt.current) return;
      const gone = Date.now() - awayAt.current;
      awayAt.current = 0;
      pausedMs.current += gone;
      setMissedSeconds(Math.round(gone / 1000));
      setAway(false);
      if (wanted.current) {
        failures.current = 0;
        // Give the old session a moment to finish closing before starting a new one.
        restartTimer.current = setTimeout(() => {
          if (!wanted.current || active.current) return;
          try {
            begin();
          } catch {
            scheduleRestart(500);
          }
        }, 400);
      }
    });
    return () => sub.remove();
  }, [begin, scheduleRestart]);

  /** Ask for microphone + speech permission, then start. Returns false if refused. */
  const start = useCallback(async () => {
    const perm = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!perm.granted) {
      setFatal('Zuri needs the microphone and speech recognition to transcribe. Allow them in Settings and try again.');
      return false;
    }
    setSegments([]);
    setInterim('');
    setFatal('');
    setWarning('');
    setAudioParts([]);
    audioRef.current = [];
    setAway(false);
    setMissedSeconds(0);
    awayAt.current = 0;
    failures.current = 0;
    startedAt.current = Date.now();
    pausedMs.current = 0;
    segStart.current = null;
    wanted.current = true;
    begin();
    return true;
  }, [begin]);

  const pause = useCallback(() => {
    wanted.current = false;
    if (restartTimer.current) clearTimeout(restartTimer.current);
    pausedAt.current = Date.now();
    if (!active.current) return;
    try {
      ExpoSpeechRecognitionModule.stop();
    } catch {
      // not running
    }
  }, []);

  const resume = useCallback(() => {
    failures.current = 0;
    if (pausedAt.current) pausedMs.current += Date.now() - pausedAt.current;
    pausedAt.current = 0;
    wanted.current = true;
    begin();
  }, [begin]);

  /** Stop and wait (max 4 s) for the last words to arrive. */
  const stop = useCallback(async () => {
    wanted.current = false;
    if (restartTimer.current) clearTimeout(restartTimer.current);
    if (awayAt.current) {
      // Stopped from the notification shade or after coming back: the time away isn't lecture time.
      pausedMs.current += Date.now() - awayAt.current;
      awayAt.current = 0;
      setAway(false);
    }
    // Only stop a session that's running; stopping an idle recognizer can crash some phones.
    if (!active.current) return;
    await new Promise<void>((resolve) => {
      stopResolve.current = resolve;
      try {
        ExpoSpeechRecognitionModule.stop();
      } catch {
        resolve();
      }
      setTimeout(resolve, 4000);
    });
  }, []);

  /** Seconds on the lecture clock (excluding pauses). */
  const elapsed = useCallback(
    () => (startedAt.current ? clock() - (awayAt.current ? (Date.now() - awayAt.current) / 1000 : 0) : 0),
    []
  );

  const audioUris = audioParts.map((p) => p.uri);
  /** Audio files written so far (up to date even straight after stop()). */
  const audioFiles = useCallback(() => audioRef.current, []);

  return {
    segments,
    interim,
    listening,
    level,
    warning,
    fatal,
    audioUris,
    audioParts,
    audioFiles,
    away,
    missedSeconds,
    start,
    pause,
    resume,
    stop,
    elapsed,
  };
}
