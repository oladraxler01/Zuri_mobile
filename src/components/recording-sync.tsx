import React, { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform, View } from 'react-native';
import { Button, Text, makeStyles } from '@/theme';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useNetwork } from '@/context/network-context';
import { anyNetwork, onUploadNow, setActive, syncState, uploadNow, useRecordingSync } from '@/hooks/use-recording-sync';
import { useSession } from '@/context/session-context';
import { ApiError, currentUser } from '@/services/api-client';
import { useFlag } from '@/services/feature-flags';
import { backUpRecording, backupFailure, flushRemovals } from '@/services/recording-backup';
import { localDataOwner } from '@/utils/account-owner';
import type { Lecture } from '@/types/lecture';
import { lectureTitle } from '@/components/lecture/lecture-card';
import { useSchoolWords } from '@/context/school-words-context';
import { reword, type SchoolWords } from '@/utils/school-words';

const RETRY_MS = 5 * 60_000;

const titleOf = (l: Lecture, words: SchoolWords) => lectureTitle(l, words) || `${l.courseCode} ${words.lecture}`;

// ─── the worker ────────────────────────────────────────────────────────

/**
 * Sends lecture recordings to Zuri, one at a time, oldest first, including those made
 * before this existed. Runs when the app opens or comes back, when the connection
 * changes, after a new recording, and every 5 minutes while something is left.
 * On mobile data it waits for Wi-Fi unless the student allowed it. Renders nothing.
 */
export function RecordingSync() {
  const words = useSchoolWords();
  const on = useFlag('recording');
  const { isOnline, isMetered } = useNetwork();
  const { user } = useSession();
  const { lectures, loaded, updateLecture, dropLocalAudio } = useLectures();
  const { state: academic } = useAcademic();

  const latest = useRef({ on, isOnline, isMetered, lectures, loaded, user, words, prefs: academic.preferences });
  latest.current = { on, isOnline, isMetered, lectures, loaded, user, words, prefs: academic.preferences };
  const running = useRef(false);

  const run = useCallback(async () => {
    const ready = () => {
      const s = latest.current;
      return s.loaded && s.isOnline && !!s.user && !!currentUser();
    };
    if (running.current || Platform.OS === 'web' || !ready()) return;
    running.current = true;
    const tried = new Set<string>();
    try {
      // Never send one account's recordings to another account.
      if ((await localDataOwner()) !== currentUser()?.id) return;
      const owner = currentUser()?.id;
      const allowed = (id: string) => {
        const s = latest.current;
        return (
          ready() &&
          currentUser()?.id === owner &&
          s.on &&
          s.lectures.some((l) => l.id === id) &&
          (!s.isMetered || s.prefs.uploadOnWifiOnly === false || anyNetwork.has(id))
        );
      };
      for (;;) {
        await flushRemovals();
        const next = [...latest.current.lectures].reverse().find((l) => !tried.has(l.id) && syncState(l) === 'not-synced' && allowed(l.id));
        if (!next) return;
        tried.add(next.id);
        setActive({ id: next.id, fraction: 0 });
        try {
          const done = await backUpRecording(
            next,
            titleOf(next, latest.current.words),
            () => allowed(next.id),
            (fraction) => setActive({ id: next.id, fraction }),
          );
          if (!done) continue;
          updateLecture(next.id, { backup: { state: 'synced', ...done } });
          anyNetwork.delete(next.id);
          // "Keep audio after processing" is off: the phone's copy may go now that Zuri has it.
          const now = latest.current.lectures.find((l) => l.id === next.id);
          if (latest.current.prefs.keepAudio === false && now && !now.liveTranscript && now.status === 'ready') dropLocalAudio(next.id);
        } catch (e) {
          const why = backupFailure(e);
          if (why === 'refused') {
            anyNetwork.delete(next.id);
            updateLecture(next.id, { backup: { state: 'refused', error: e instanceof Error ? e.message : undefined } });
          } else if (why === 'off' || (e instanceof ApiError && e.kind !== 'server')) {
            return; // not switched on, signed out, or no connection: the next trigger tries again
          } else {
            console.warn('[recordings] upload failed, will try again', e);
          }
        } finally {
          setActive(null);
        }
      }
    } catch (e) {
      console.warn('[recordings] sync stopped, will try again', e);
    } finally {
      running.current = false;
    }
  }, [updateLecture, dropLocalAudio]);

  // Something changed that could let an upload start (or left something to delete).
  const waiting = lectures.filter((l) => syncState(l) === 'not-synced').length;
  const wifiOnly = academic.preferences.uploadOnWifiOnly !== false;
  useEffect(() => {
    run();
  }, [run, on, isOnline, isMetered, loaded, user, waiting, lectures.length, wifiOnly]);

  useEffect(() => {
    const kick = () => {
      run();
    };
    const off = onUploadNow(kick);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && kick());
    const timer = setInterval(kick, RETRY_MS);
    return () => {
      off();
      sub.remove();
      clearInterval(timer);
    };
  }, [run]);

  return null;
}

// ─── on the lecture screen ─────────────────────────────────────────────

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');

/** Where this recording stands: not synced yet (and why), uploading, or saved on Zuri. */
export function RecordingSyncRow({ lecture }: { lecture: Lecture }) {
  const words = useSchoolWords();
  const styles = useStyles();
  const { state, fraction } = useRecordingSync(lecture);
  const { isOnline, isMetered } = useNetwork();
  const { state: academic } = useAcademic();
  const { updateLecture } = useLectures();
  if (!state) return null;

  const waitsForWifi = isMetered && academic.preferences.uploadOnWifiOnly !== false && !anyNetwork.has(lecture.id);
  const ended = !!lecture.backup?.until && new Date(lecture.backup.until).getTime() <= Date.now();
  const text =
    state === 'synced'
      ? ended
        ? `Zuri’s copy of this recording was due to be deleted on ${day(lecture.backup?.until)}.`
        : `Recording saved on Zuri${lecture.backup?.until ? ` until ${day(lecture.backup.until)}` : ''}.`
      : state === 'uploading'
        ? `Uploading recording ${Math.round(fraction * 100)}%. It stays on this phone.`
        : state === 'refused'
          ? `Not synced. ${reword(lecture.backup?.error ?? 'Zuri couldn’t save this recording.', words)}`
          : `Recording not synced yet. ${!isOnline ? 'It uploads when you’re back online.' : waitsForWifi ? 'It uploads on Wi-Fi.' : 'It uploads while the app is open.'}`;
  const retry = () => {
    if (state === 'refused') updateLecture(lecture.id, { backup: undefined });
    uploadNow(lecture.id);
  };
  return (
    <View style={styles.row} accessibilityLiveRegion="polite">
      <Text variant="footnote" color="text-muted" style={styles.text}>
        {text}
      </Text>
      {isOnline && (state === 'refused' || (state === 'not-synced' && waitsForWifi)) && (
        <Button label={state === 'refused' ? 'Try again' : 'Use mobile data'} variant="secondary" onPress={retry} />
      )}
    </View>
  );
}

const useStyles = makeStyles(({ space }) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3], paddingHorizontal: space[4], paddingVertical: space[2] },
  text: { flex: 1 },
}));
