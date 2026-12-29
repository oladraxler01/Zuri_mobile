import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { isRecordingBusy, onRecordingBusyChange } from '@/services/recording/busy';
import { VOICE_ERRORS, type Recognizer } from '@/services/voice/conversation';
import { createRecognizer, requestVoicePermission } from '@/services/voice/native';

const RECORDING = 'Finish your lecture recording first. The microphone is busy.';
/** The phone stops listening after a pause. This many pauses in a row without a word ends dictation. */
const QUIET_ENDS = 3;

/**
 * Speaking instead of typing, in the message box you're already in. The words go to
 * `onText` as they're heard, after whatever was typed before. Nothing is sent: the
 * student reads it, fixes it and presses Send. (Hands-free talking is a separate
 * thing: hooks/use-voice-conversation.)
 */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState('');
  const write = useRef(onText);
  useEffect(() => {
    write.current = onText;
  });
  const session = useRef<{ rec: Recognizer; off: () => void; timer?: ReturnType<typeof setTimeout> } | null>(null);
  /** Goes up on every start and stop, so a permission answer that comes late is ignored. */
  const turn = useRef(0);

  const stop = useCallback((why = '') => {
    turn.current++;
    const s = session.current;
    session.current = null;
    setListening(false);
    setProblem(why);
    if (!s) return;
    if (s.timer) clearTimeout(s.timer);
    s.off();
    s.rec.abort();
  }, []);

  const start = useCallback(
    async (typed: string) => {
      if (session.current) return;
      setProblem('');
      if (isRecordingBusy()) return setProblem(RECORDING);
      const mine = ++turn.current;
      const allowed = await requestVoicePermission();
      if (mine !== turn.current) return;
      if (!allowed) return setProblem(VOICE_ERRORS['not-allowed']);

      const said = [typed.trim()];
      let current = '';
      let quiet = 0;
      const rec = createRecognizer();
      const off = rec.subscribe({
        onResult: (text, isFinal) => {
          quiet = 0;
          current = text.trim();
          write.current([...said, current].filter(Boolean).join(' '));
          if (!isFinal) return;
          said.push(current);
          current = '';
        },
        onEnd: () => {
          if (current) said.push(current);
          current = '';
          if (++quiet >= QUIET_ENDS) return stop();
          if (session.current) session.current.timer = setTimeout(() => rec.start(), 250);
        },
        onError: (code) => {
          if (VOICE_ERRORS[code]) stop(VOICE_ERRORS[code]);
          else if (code === 'network') stop('No connection, so your phone can’t turn speech into words. You can still type.');
          // Anything else is a pause: onEnd listens again.
        },
      });
      session.current = { rec, off };
      setListening(true);
      rec.start();
    },
    [stop],
  );

  useEffect(() => {
    const app = AppState.addEventListener('change', (s) => {
      if (s === 'background' && session.current) stop();
    });
    const busy = onRecordingBusyChange((b) => {
      if (b && session.current) stop(RECORDING);
    });
    return () => {
      app.remove();
      busy();
      stop();
    };
  }, [stop]);

  return { listening, problem, start, stop };
}
