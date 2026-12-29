import { END_OF_TURN_MS, isBargeIn, takeSentences, toSpeakable, turnIsReady } from '@/utils/voice-turns';

/**
 * Talk to Zuri: the turn-taking of a hands-free conversation.
 *
 *   listening → (1.2 s of silence after 2+ words) → thinking → speaking → listening …
 *
 * - The answer streams in and is spoken sentence by sentence, so Zuri starts
 *   talking before the whole answer has arrived.
 * - The microphone stays on while Zuri talks. If the student says 2+ words Zuri
 *   hasn't just said (so not Zuri's own voice coming back), Zuri stops and listens.
 * - Only the recognized words leave the phone; no audio is kept or sent to Zuri.
 *
 * The microphone, the voice and the AI call are passed in, so this runs (and is
 * tested) without native modules. `native.ts` has the real ones.
 */

export type VoiceState = 'idle' | 'listening' | 'thinking' | 'speaking' | 'error';

export interface RecognizerEvents {
  onResult: (text: string, isFinal: boolean) => void;
  onEnd: () => void;
  onError: (code: string) => void;
}

export interface Recognizer {
  /** Starts a fresh listening session. Results come through the events. */
  start: () => void;
  /** Stops at once; `onEnd` follows. */
  abort: () => void;
  subscribe: (events: RecognizerEvents) => () => void;
}

export interface Speaker {
  /** Queues `text` after anything already being spoken. `done` runs when it finishes or is stopped. */
  speak: (text: string, done: () => void) => void;
  stop: () => void;
}

export interface VoiceTurn {
  role: 'user' | 'zuri';
  content: string;
}

export type AskFn = (question: string, history: VoiceTurn[], onText: (soFar: string) => void, signal: AbortSignal) => Promise<string>;

export interface VoiceDeps {
  recognizer: Recognizer;
  speaker: Speaker;
  ask: AskFn;
  /** Why voice can't start right now (e.g. a lecture is being recorded), or null. */
  blocker?: () => string | null;
  /** The message to show and say when today's AI requests are used up, or null if some are left. */
  quotaMessage?: () => string | null;
  /** Classifies a failed answer. */
  isQuotaError?: (e: unknown) => boolean;
}

export interface VoiceSnapshot {
  state: VoiceState;
  /** What the student is saying (this turn). */
  heard: string;
  /** The student's last question, sent. */
  question: string;
  /** Zuri's answer so far, as words to show under the ring. */
  answer: string;
  muted: boolean;
  /** Plain-words error or notice, if any. */
  message: string;
  /** The conversation so far (for "Type instead"). */
  turns: VoiceTurn[];
}

export const VOICE_ERRORS: Record<string, string> = {
  'not-allowed': 'Zuri needs the microphone and speech recognition. Allow them in Settings, then try again.',
  'service-not-allowed': 'Speech recognition is turned off on this phone. Turn it on in Settings, then try again.',
  'audio-capture': 'The microphone isn’t available. Close other apps using it, then try again.',
};

export class VoiceConversation {
  private snap: VoiceSnapshot = {
    state: 'idle',
    heard: '',
    question: '',
    answer: '',
    muted: false,
    message: '',
    turns: [],
  };
  private listeners = new Set<(s: VoiceSnapshot) => void>();
  private unsubscribe: (() => void) | null = null;

  private running = false; // a conversation is on (not ended)
  private listeningSession = false; // the recognizer is running
  private accepting = false; // results belong to the current session
  private finals: string[] = [];
  private silence: ReturnType<typeof setTimeout> | null = null;
  private restartTimer: ReturnType<typeof setTimeout> | null = null;
  private quietRestarts = 0;

  private turn = 0; // bumps on every new answer, so late callbacks of an old one are ignored
  private abort: AbortController | null = null;
  private pending = 0; // sentences queued but not finished
  private streamDone = false;
  private spoken = ''; // what Zuri has said aloud this answer
  private endAfterSpeech = false;

  constructor(private deps: VoiceDeps) {}

  get snapshot(): VoiceSnapshot {
    return this.snap;
  }

  subscribe(fn: (s: VoiceSnapshot) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private set(patch: Partial<VoiceSnapshot>) {
    this.snap = { ...this.snap, ...patch };
    this.listeners.forEach((fn) => fn(this.snap));
  }

  // ── Starting and ending ───────────────────────────────────────────────────

  start() {
    const blocked = this.deps.blocker?.();
    if (blocked) {
      this.set({ state: 'error', message: blocked });
      return;
    }
    if (!this.unsubscribe) {
      this.unsubscribe = this.deps.recognizer.subscribe({
        onResult: (t, f) => this.onResult(t, f),
        onEnd: () => this.onEnd(),
        onError: (c) => this.onError(c),
      });
    }
    this.running = true;
    this.quietRestarts = 0;
    this.set({
      state: 'listening',
      message: '',
      heard: '',
      answer: this.snap.state === 'error' ? '' : this.snap.answer,
    });
    if (!this.snap.muted) this.listen();
  }

  /** Ends the conversation: microphone, voice and answer all stop. */
  stop() {
    this.running = false;
    this.cancelAnswer();
    this.clearTimers();
    this.stopListening();
    this.unsubscribe?.();
    this.unsubscribe = null;
    this.set({ state: 'idle', heard: '' });
  }

  /** Ends with a message on screen (e.g. the app went to the background). */
  pause(message: string) {
    if (!this.running) return;
    this.stop();
    this.set({ message });
  }

  /** The big ring: stops Zuri talking, or starts listening again. */
  tap() {
    const { state } = this.snap;
    if (state === 'speaking' || state === 'thinking') this.interrupt();
    else if (state === 'idle' || state === 'error') this.start();
  }

  setMuted(muted: boolean) {
    this.set({ muted });
    if (!this.running) return;
    if (muted) {
      this.clearSilence();
      this.stopListening();
      if (this.snap.state === 'listening') this.set({ heard: '' });
    } else {
      this.listen();
    }
  }

  // ── Listening ─────────────────────────────────────────────────────────────

  private listen() {
    if (!this.running || this.snap.muted) return;
    this.finals = [];
    if (this.listeningSession) {
      // Start a clean session once the current one has ended (see onEnd).
      this.accepting = false;
      this.deps.recognizer.abort();
      return;
    }
    this.listeningSession = true;
    this.accepting = true;
    this.deps.recognizer.start();
  }

  private stopListening() {
    this.accepting = false;
    if (this.listeningSession) this.deps.recognizer.abort();
  }

  private onEnd() {
    this.listeningSession = false;
    this.accepting = false;
    if (!this.running || this.snap.muted || this.snap.state === 'error') return;
    // Phones end recognition after a pause; keep it going, but not in a tight loop.
    if (this.restartTimer) clearTimeout(this.restartTimer);
    const delay = Math.min(250 * 2 ** this.quietRestarts++, 1000);
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null;
      this.listen();
    }, delay);
  }

  private onError(code: string) {
    if (!this.running) return;
    const fatal = VOICE_ERRORS[code];
    if (fatal) {
      this.fail(fatal);
      return;
    }
    if (code === 'network' && this.snap.state === 'listening')
      this.set({
        message: 'No connection. Zuri will listen again when you’re back online.',
      });
    // Anything else (no speech, a pause, an interruption): onEnd restarts.
  }

  private onResult(text: string, isFinal: boolean) {
    if (!this.running || !this.accepting) return;
    this.quietRestarts = 0;
    const said = text.trim();
    let heard: string;
    if (isFinal) {
      if (said) this.finals.push(said);
      heard = this.finals.join(' ');
    } else {
      heard = [...this.finals, said].filter(Boolean).join(' ');
    }
    const { state } = this.snap;
    if (state === 'listening') {
      this.set({ heard, message: '' });
      this.clearSilence();
      this.silence = setTimeout(() => this.endOfTurn(), END_OF_TURN_MS);
      return;
    }
    if ((state === 'speaking' || state === 'thinking') && isBargeIn(heard, this.spoken)) {
      // The student is cutting in: what they've said so far starts their new turn.
      this.interrupt(heard);
    }
  }

  private endOfTurn() {
    this.silence = null;
    if (this.snap.state !== 'listening') return;
    if (turnIsReady(this.snap.heard, END_OF_TURN_MS)) void this.send(this.snap.heard);
  }

  // ── Answering ─────────────────────────────────────────────────────────────

  private async send(question: string) {
    const quota = this.deps.quotaMessage?.();
    if (quota) {
      this.endWith(quota);
      return;
    }
    const turn = ++this.turn;
    const abort = new AbortController();
    this.abort = abort;
    this.pending = 0;
    this.streamDone = false;
    this.spoken = '';
    this.endAfterSpeech = false;
    const history = this.snap.turns;
    this.set({
      state: 'thinking',
      question,
      heard: '',
      answer: '',
      turns: [...history, { role: 'user', content: question }],
    });
    // A fresh listening session, so the student can cut in.
    this.listen();

    let consumed = 0;
    const speakNew = (soFar: string, flush: boolean) => {
      const { sentences } = takeSentences(soFar.slice(consumed), flush);
      // Advance past what was taken: everything when flushing, else up to the last whole sentence.
      if (flush) consumed = soFar.length;
      else if (sentences.length) {
        const rest = takeSentences(soFar.slice(consumed)).rest;
        consumed = soFar.length - rest.length;
      }
      sentences.forEach((s) => this.say(s, turn));
    };

    try {
      const answer = await this.deps.ask(
        question,
        history,
        (soFar) => {
          if (turn !== this.turn) return;
          this.set({ answer: toSpeakable(soFar) });
          speakNew(soFar, false);
        },
        abort.signal
      );
      if (turn !== this.turn) return;
      if (answer.length < consumed) consumed = answer.length;
      speakNew(answer, true);
      const words = toSpeakable(answer);
      this.set({
        answer: words,
        turns: [...this.snap.turns, { role: 'zuri', content: words }],
      });
      if (!this.spoken) this.say('Sorry, I didn’t get an answer. Please ask again.', turn);
    } catch (e) {
      if (turn !== this.turn || abort.signal.aborted) return;
      if (this.deps.isQuotaError?.(e)) {
        this.endWith(this.deps.quotaMessage?.() || (e instanceof Error ? e.message : 'You’ve used today’s AI requests.'));
        return;
      }
      const why = e instanceof Error && e.message ? e.message : 'Zuri’s AI isn’t available right now.';
      this.set({ message: why });
      this.say('Sorry, I couldn’t answer that. Please try again.', turn);
    }
    this.streamDone = true;
    this.maybeDone(turn);
  }

  private say(sentence: string, turn: number) {
    const words = toSpeakable(sentence);
    if (!words || turn !== this.turn) return;
    this.pending++;
    this.spoken += ` ${words}`;
    if (this.snap.state === 'thinking') this.set({ state: 'speaking' });
    this.deps.speaker.speak(words, () => {
      if (turn !== this.turn) return;
      this.pending = Math.max(0, this.pending - 1);
      this.maybeDone(turn);
    });
  }

  private maybeDone(turn: number) {
    if (turn !== this.turn || !this.streamDone || this.pending > 0) return;
    this.abort = null;
    if (this.endAfterSpeech) {
      this.finishEnd();
      return;
    }
    if (!this.running) return;
    this.set({ state: 'listening', heard: '' });
    this.listen(); // drop anything picked up while Zuri was talking
  }

  /** Stops the answer being spoken (or still coming) and listens. */
  private interrupt(heard = '') {
    this.cancelAnswer();
    this.set({ state: 'listening', heard });
    if (heard) {
      // Keep this session: the student is mid-sentence.
      this.clearSilence();
      this.silence = setTimeout(() => this.endOfTurn(), END_OF_TURN_MS);
    } else {
      this.listen();
    }
  }

  private cancelAnswer() {
    this.turn++;
    this.abort?.abort();
    this.abort = null;
    this.pending = 0;
    this.spoken = '';
    this.deps.speaker.stop();
  }

  /** Says `message`, shows it, then ends the conversation (e.g. no AI requests left today). */
  private endWith(message: string) {
    const turn = ++this.turn;
    this.clearSilence();
    this.stopListening();
    this.running = false;
    this.endAfterSpeech = true;
    this.streamDone = true;
    this.pending = 0;
    this.set({ state: 'speaking', message, heard: '' });
    this.say(message, turn);
    if (!this.pending) this.finishEnd();
  }

  private finishEnd() {
    this.endAfterSpeech = false;
    const message = this.snap.message;
    this.stop();
    this.set({ state: 'error', message });
  }

  /** Stops with a plain-words error on screen. */
  fail(message: string) {
    this.stop();
    this.set({ state: 'error', message });
  }

  private clearSilence() {
    if (this.silence) clearTimeout(this.silence);
    this.silence = null;
  }

  private clearTimers() {
    this.clearSilence();
    if (this.restartTimer) clearTimeout(this.restartTimer);
    this.restartTimer = null;
  }
}
