import { useEffect, useMemo, useRef, useState } from 'react';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import type { Lecture } from '@/types/lecture';

/**
 * Plays a lecture's recording. One made with live text can be several files, one per
 * listening session: they play one after another, and `audioPartStarts` says where
 * each begins on the lecture's clock.
 */
export function useLectureAudio(lecture: Lecture | undefined) {
  const parts = useMemo(
    () => [lecture?.audioUri, ...(lecture?.extraAudioUris ?? [])].filter((u): u is string => !!u),
    [lecture?.audioUri, lecture?.extraAudioUris],
  );
  const starts = lecture?.audioPartStarts?.length === parts.length ? lecture.audioPartStarts : null;
  const [part, setPart] = useState(0);
  const pending = useRef<{ t: number; play: boolean } | null>(null);
  const player = useAudioPlayer(parts[0] ? { uri: parts[0] } : null);
  const status = useAudioPlayerStatus(player);
  const canPlay = parts.length > 0 && status.isLoaded;

  const loadPart = (idx: number, at = 0, play = false) => {
    if (idx === part) {
      player.seekTo(at);
      if (play) player.play();
      return;
    }
    pending.current = { t: at, play };
    setPart(idx);
    try {
      player.replace({ uri: parts[idx] });
    } catch (e) {
      console.warn('[lecture] could not load audio part', e);
    }
  };

  // After switching file: seek, and play, once it's loaded.
  useEffect(() => {
    if (!status.isLoaded || !pending.current) return;
    const { t, play } = pending.current;
    pending.current = null;
    if (t > 0) player.seekTo(t);
    if (play) player.play();
  }, [status.isLoaded, part]);

  // One part finished: carry on with the next.
  useEffect(() => {
    if (status.didJustFinish && part < parts.length - 1) loadPart(part + 1, 0, true);
  }, [status.didJustFinish]);

  /** Go to a second on the lecture's clock, in whichever file holds it. */
  const seek = (seconds: number, play = true) => {
    if (!canPlay) return;
    let idx = starts ? 0 : part;
    if (starts) starts.forEach((s, i) => s <= seconds && (idx = i));
    loadPart(idx, Math.max(0, seconds - (starts ? starts[idx] : 0)), play);
  };

  return {
    player,
    status,
    canPlay,
    seek,
    /** Seconds on the lecture's clock. */
    time: (starts?.[part] ?? 0) + (status.currentTime || 0),
    part: parts.length > 1 ? { index: part, count: parts.length, go: (i: number) => loadPart(i, 0, true) } : undefined,
  };
}
