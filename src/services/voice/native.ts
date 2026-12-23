import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { AVAudioSessionCategory, AVAudioSessionCategoryOptions, AVAudioSessionMode, ExpoSpeechRecognitionModule } from 'expo-speech-recognition';
import { loadJSON, saveJSON } from '@/utils/storage';
import type { Recognizer, RecognizerEvents, Speaker } from './conversation';

/**
 * The phone's own speech recognition (Google on Android, Apple on iPhone) and
 * its own voice (expo-speech) for Talk to Zuri. No audio is recorded or sent
 * to Zuri: only the recognized words go to the AI. The phone may send the sound
 * to Google or Apple to recognize it, and the first-use note says so.
 */

/**
 * expo-speech came with 1.3.1. Importing it on a 1.3.0 phone, which gets the
 * same updates, would crash the screen, so it is loaded only when it's there.
 */
const hasSpeech = () => !!requireOptionalNativeModule('ExpoSpeech');
// eslint-disable-next-line @typescript-eslint/no-require-imports
const speech = (): typeof import('expo-speech') => require('expo-speech');

export function voiceAvailable(): boolean {
  if (Platform.OS === 'web') return false;
  try {
    return hasSpeech() && ExpoSpeechRecognitionModule.isRecognitionAvailable();
  } catch {
    return false;
  }
}

/** Asks for the microphone and speech recognition. */
export async function requestVoicePermission(): Promise<boolean> {
  try {
    const res = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    return !!res.granted;
  } catch {
    return false;
  }
}

/** Nigerian English first; British English if the phone doesn't have it. */
const LANGS = ['en-NG', 'en-GB'];

export function createRecognizer(): Recognizer {
  let lang = 0;
  return {
    start() {
      try {
        ExpoSpeechRecognitionModule.start({
          lang: LANGS[lang],
          interimResults: true,
          continuous: true,
          addsPunctuation: true,
          // iPhone: echo cancellation, so Zuri's own voice isn't heard as the student,
          // and the answer plays from the loudspeaker (or earphones), not the earpiece.
          iosVoiceProcessingEnabled: true,
          iosCategory: {
            category: AVAudioSessionCategory.playAndRecord,
            categoryOptions: [AVAudioSessionCategoryOptions.defaultToSpeaker, AVAudioSessionCategoryOptions.allowBluetooth],
            mode: AVAudioSessionMode.voiceChat,
          },
        });
      } catch {
        // The 'end' event doesn't come if it never started: the error handler below runs instead.
      }
    },
    abort() {
      try {
        ExpoSpeechRecognitionModule.abort();
      } catch {
        // Not running.
      }
    },
    subscribe(events: RecognizerEvents) {
      const subs = [
        ExpoSpeechRecognitionModule.addListener('result', (e) => events.onResult(e.results[0]?.transcript ?? '', e.isFinal)),
        ExpoSpeechRecognitionModule.addListener('end', () => events.onEnd()),
        ExpoSpeechRecognitionModule.addListener('error', (e) => {
          if (e.error === 'language-not-supported' && lang < LANGS.length - 1) {
            lang++;
            return; // 'end' follows and starts again in the next language
          }
          events.onError(e.error);
        }),
      ];
      return () => subs.forEach((s) => s.remove());
    },
  };
}

// ── Zuri's voice ─────────────────────────────────────────────────────────────

export interface VoiceSettings {
  /** A voice id from the phone, or undefined for the best one we can find. */
  voice?: string;
  /** 0.85 slower, 1 normal, 1.15 faster. */
  rate: number;
  /** The first-use note has been seen. */
  introSeen?: boolean;
}

const KEY = 'zuri.voice.v1';
let settings: VoiceSettings = { rate: 1 };
let loaded: Promise<VoiceSettings> | null = null;

export function loadVoiceSettings(): Promise<VoiceSettings> {
  loaded ??= loadJSON<VoiceSettings>(KEY).then((s) => (settings = { ...settings, ...(s ?? {}) }));
  return loaded;
}

export function saveVoiceSettings(patch: Partial<VoiceSettings>): VoiceSettings {
  settings = { ...settings, ...patch };
  loaded = Promise.resolve(settings);
  saveJSON(KEY, settings);
  return settings;
}

export interface VoiceOption {
  id: string;
  name: string;
  language: string;
}

/** The phone's English voices: Nigerian first, then British, then the rest; better quality first. */
export async function englishVoices(): Promise<VoiceOption[]> {
  try {
    const Speech = speech();
    const all = await Speech.getAvailableVoicesAsync();
    const rank = (lang: string) => (/en[-_]NG/i.test(lang) ? 0 : /en[-_]GB/i.test(lang) ? 1 : 2);
    return all
      .filter((v) => /^en/i.test(v.language))
      .sort((a, b) => rank(a.language) - rank(b.language) || (a.quality === b.quality ? 0 : a.quality === Speech.VoiceQuality.Enhanced ? -1 : 1))
      .map((v) => ({ id: v.identifier, name: v.name, language: v.language }));
  } catch {
    return [];
  }
}

export function createSpeaker(): Speaker {
  let best: string | undefined;
  let language = 'en-GB';
  englishVoices().then((voices) => {
    best = voices[0]?.id;
    if (voices[0]) language = voices[0].language.replace('_', '-');
  });
  return {
    speak(text, done) {
      let finished = false;
      const end = () => {
        if (finished) return;
        finished = true;
        done();
      };
      speech().speak(text, {
        language,
        voice: settings.voice ?? best,
        rate: settings.rate,
        onDone: end,
        onStopped: end,
        onError: end,
      });
    },
    stop() {
      speech().stop().catch(() => undefined);
    },
  };
}

/** Plays a short sample, for the voice settings. */
export function sampleVoice(voice: string | undefined, rate: number) {
  speech().stop().catch(() => undefined);
  speech().speak('Hi, I’m Zuri. Ask me anything about your classes.', {
    voice,
    rate,
    language: 'en-GB',
  });
}
