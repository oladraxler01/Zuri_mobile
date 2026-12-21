import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { isRecordingBusy, onRecordingBusyChange } from '@/services/recording/busy';
import { VoiceConversation, type VoiceDeps, type VoiceSnapshot } from '@/services/voice/conversation';

const RECORDING = 'Finish or pause your lecture recording first. The microphone is busy.';

/**
 * A Talk to Zuri conversation for a screen. Everything stops when the app goes
 * to the background, when a lecture recording takes the microphone, and when
 * the screen closes.
 */
export function useVoiceConversation(makeDeps: () => VoiceDeps) {
  const [convo] = useState(() => {
    const deps = makeDeps();
    return new VoiceConversation({ ...deps, blocker: () => (isRecordingBusy() ? RECORDING : (deps.blocker?.() ?? null)) });
  });
  const [snap, setSnap] = useState<VoiceSnapshot>(convo.snapshot);

  useEffect(() => {
    const off = convo.subscribe(setSnap);
    const app = AppState.addEventListener('change', (s) => {
      if (s !== 'active') convo.pause('Paused while you were away. Tap the circle to talk again.');
    });
    const busy = onRecordingBusyChange((b) => {
      if (b) convo.pause(RECORDING);
    });
    return () => {
      off();
      app.remove();
      busy();
      convo.stop();
    };
  }, [convo]);

  return { ...snap, convo };
}
