/**
 * Every screen a student can reach, opened with the app's real stores, in every kind of trouble. It must never
 * crash, never be blank, never load for ever, and always leave a way on that a screen reader can name.
 */
import React from 'react';
import { act, render } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { FakeZuri } from './helpers/server';
import { fillPhone } from './helpers/student';
import { emptyDisk } from './helpers/files';
import { clearSession, saveSession } from '@/services/api-client';
import { ThemeProvider } from '@/theme';
import { onePagePerTap } from '@/utils/one-page-per-tap';
import { NetworkProvider } from '@/context/network-context';
import { SessionProvider } from '@/context/session-context';
import { AcademicProvider } from '@/context/academic-context';
import { LecturesProvider } from '@/context/lectures-context';
import { MaterialsProvider } from '@/context/materials-context';
import { PlannerProvider } from '@/context/planner-context';
import { FeedProvider } from '@/context/feed-context';
import { ProgressProvider } from '@/context/progress-context';
import { ConversationsProvider } from '@/context/conversations-context';
import { ResearchProvider } from '@/context/research-context';
import { LecturerProvider } from '@/context/lecturer-context';
import { InstitutionProvider } from '@/context/institution-context';
import { SchoolWordsProvider } from '@/components/school-words-provider';

jest.mock('expo-document-picker', () => ({ getDocumentAsync: async () => ({ canceled: true, assets: null }) }));
const mockRouter = { push: jest.fn(), replace: jest.fn(), back: jest.fn(), navigate: jest.fn(), dismissAll: jest.fn(), dismissTo: jest.fn(), setParams: jest.fn(), canGoBack: () => false, canDismiss: () => false };
let mockParams: Record<string, string> = {};
let mockRedirected: unknown = null;
jest.mock('expo-router', () => {
  const R = require('react');
  const Through = ({ children }: { children?: React.ReactNode }) => R.createElement(R.Fragment, null, children);
  // Looked up when used: the app's files ask for this before mockRouter exists.
  const router = Object.fromEntries(['push', 'replace', 'back', 'navigate', 'dismissAll', 'dismissTo', 'setParams', 'canGoBack', 'canDismiss'].map((k) => [k, (...a: unknown[]) => (mockRouter as any)[k](...a)]));
  return {
    router,
    useRouter: () => router,
    useLocalSearchParams: () => mockParams,
    useGlobalSearchParams: () => mockParams,
    usePathname: () => '/',
    useSegments: () => [],
    useNavigation: () => ({ dispatch: jest.fn(), addListener: () => () => {}, setOptions: jest.fn() }),
    usePreventRemove: () => {},
    useFocusEffect: (fn: () => void) => R.useEffect(fn, [fn]),
    useIsFocused: () => true,
    Redirect: ({ href }: { href: unknown }) => {
      mockRedirected = href;
      return null;
    },
    Link: Through,
    Stack: Object.assign(Through, { Screen: () => null }),
    Tabs: Object.assign(Through, { Screen: () => null }),
    Slot: Through,
  };
});
let mockNet: (s: object) => void = () => {};
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: { addEventListener: (fn: typeof mockNet) => ((mockNet = fn), () => {}), fetch: async () => ({ isConnected: true }) },
}));
jest.mock('expo-secure-store', () => {
  let v: string | null = null;
  return { getItemAsync: async () => v, setItemAsync: async (_: string, x: string) => void (v = x), deleteItemAsync: async () => void (v = null) };
});
jest.mock('expo-notifications', () => new Proxy({ __esModule: true } as Record<string, unknown>, {
  get: (known, k: string) =>
    k in known || k === 'default' ? known[k] : /^add.*Listener$/.test(k) ? () => ({ remove: () => {} }) : /^[A-Z]/.test(k) ? {} : /PermissionsAsync$/.test(k) ? async () => ({ status: 'denied', granted: false, canAskAgain: true }) : /^getAll/.test(k) ? async () => [] : async () => undefined,
}));
const mockPlayer = { pause() {}, play() {}, remove() {}, replace() {}, seekTo: async () => {}, setPlaybackRate() {}, addListener: () => ({ remove() {} }) };
jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: { ios: {}, android: {} } },
  createAudioPlayer: () => mockPlayer,
  useAudioPlayer: () => mockPlayer,
  useAudioPlayerStatus: () => ({ currentTime: 0, duration: 0, playing: false }),
  useAudioRecorder: () => ({ stop: async () => {}, prepareToRecordAsync: async () => {}, record() {}, pause() {}, isRecording: false, uri: null }),
  useAudioRecorderState: () => ({ durationMillis: 0, metering: -60, isRecording: false }),
  getRecordingPermissionsAsync: async () => ({ granted: false, canAskAgain: true, status: 'undetermined' }),
  requestRecordingPermissionsAsync: async () => ({ granted: false, canAskAgain: false, status: 'denied' }),
  setAudioModeAsync: async () => {},
}));
jest.mock('expo-speech-recognition', () => ({
  AVAudioSessionCategory: {}, AVAudioSessionCategoryOptions: {}, AVAudioSessionMode: {}, useSpeechRecognitionEvent: () => {},
  ExpoSpeechRecognitionModule: { addListener: () => ({ remove() {} }), start() {}, stop() {}, abort() {}, isRecognitionAvailable: () => false, getPermissionsAsync: async () => ({ granted: false, canAskAgain: true }), requestPermissionsAsync: async () => ({ granted: false, canAskAgain: false }) },
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: async () => true, getStringAsync: async () => '', hasStringAsync: async () => false }));
jest.mock('@sentry/react-native', () => ({ init() {}, captureException() {}, setUser() {}, wrap: (x: unknown) => x }));
jest.mock('react-native-keyboard-controller', () => jest.requireActual('react-native-keyboard-controller/jest'));
jest.mock('react-native-reanimated', () => {
  const { View, Text: T, ScrollView } = jest.requireActual('react-native');
  const same = (v: unknown) => v;
  const chain: any = new Proxy({}, { get: () => () => chain });
  return {
    __esModule: true,
    default: { View, Text: T, ScrollView, createAnimatedComponent: same },
    useSharedValue: (value: unknown) => ({ value }), useAnimatedStyle: () => ({}), useAnimatedProps: () => ({}), useDerivedValue: (f: () => unknown) => ({ value: f() }), useReducedMotion: () => false,
    withRepeat: same, withTiming: same, withSpring: same, withSequence: same, withDelay: (_: number, v: unknown) => v, cancelAnimation: () => {}, runOnJS: same, interpolate: () => 0, interpolateColor: () => '#000',
    Easing: new Proxy({}, { get: () => () => 0 }), FadeIn: chain, FadeOut: chain, FadeInDown: chain, FadeInUp: chain, LinearTransition: chain, ReduceMotion: { System: 'system' },
  };
});

// Node's own parts: the app has no types for them, and needs none.
const { appendFileSync, readdirSync, statSync } = jest.requireActual('fs');
const { join, relative } = jest.requireActual('path');
declare const __dirname: string;
const APP: string = join(__dirname, '..', 'app');
const files = (dir: string): string[] => readdirSync(dir).flatMap((f: string) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
/** Not a student's: other roles are closed in this launch, "dev" is for us, layouts draw nothing themselves. */
const NOT_THEIRS = /^(admin|institution|lecturer|teach|parent|dev)\/|_layout|^\+native|\.web\./;
const SCREENS = files(APP).map((f) => relative(APP, f).replace(/\\/g, '/').replace(/\.tsx?$/, '')).filter((f) => !NOT_THEIRS.test(f)).sort();

const KINDS: Record<string, string[]> = {
  'status/[kind]': ['session-expired', 'maintenance', 'offline', 'update'],
  'settings/[section]': ['recording', 'notifications', 'ai', 'privacy', 'appearance'],
};
function paramsFor(screen: string, there: boolean): Record<string, string> {
  if (KINDS[screen]) return { [screen.includes('kind') ? 'kind' : 'section']: there ? KINDS[screen][0] : 'nonsense' };
  if (!there) return { id: 'gone', code: 'GONE', courseId: 'gone', slotId: 'gone', conversationId: 'gone' };
  const id = screen.startsWith('lecture/') ? 'l0' : screen.startsWith('material/') ? 'm0' : screen.startsWith('course/') ? 'c0' : screen.startsWith('assessment/') ? 'a0' : screen.startsWith('scholar/paper') ? 'W0' : screen.startsWith('scholar/project/[') ? 'p0' : 'x1';
  return /\[id\]/.test(screen) ? { id } : /\[code\]/.test(screen) ? { code: 'ABC123' } : screen === 'onboarding/verify' ? { email: 'a@b.c', userId: 'u' } : {};
}

type Reply = 'good' | 'gone' | 'down' | 'error' | 'never' | 'ended' | 'junk' | 'wifi';
interface Trouble {
  reply: Reply;
  amount?: number;
  name?: (what: string, i: number) => string;
  there?: boolean;
  now?: string;
  junk?: unknown;
  signedOut?: boolean;
}
const TROUBLE: Record<string, Trouble> = {
  'a normal day': { reply: 'good', amount: 8 },
  'no internet': { reply: 'gone', amount: 8 },
  'no internet, first time': { reply: 'gone', amount: 0 },
  'Zuri never answers': { reply: 'never', amount: 0 },
  'Zuri has a fault': { reply: 'error', amount: 0 },
  'Zuri is down': { reply: 'down', amount: 0 },
  'an empty answer': { reply: 'junk', junk: {}, amount: 8 },
  'the Wi-Fi answers instead': { reply: 'wifi', amount: 8 },
  'an answer of the wrong kind': { reply: 'junk', junk: { data: 'x', items: 'x', results: {}, courses: 'x' }, amount: 8 },
  'the sign-in ended': { reply: 'ended', amount: 8 },
  'signed out': { reply: 'good', amount: 0, signedOut: true },
  'nothing yet': { reply: 'good', amount: 0 },
  'far too much': { reply: 'good', amount: 300, name: (w, i) => `${w} ${i} `.repeat(30) },
  'emoji and accents': { reply: 'good', amount: 8, name: (w, i) => `Ọmọ́lará 👩🏽‍🎓 ${w} ${i} مرحبا <b>&amp;` },
  'it was deleted': { reply: 'good', amount: 8, there: false },
  'last minute of the year': { reply: 'good', amount: 8, now: '2026-12-31T22:59:58Z' },
  'the phone’s date is years off': { reply: 'gone', amount: 8, now: '2031-02-28T10:00:00Z' },
};

let zuri: FakeZuri;
let calls: string[] = [];
function answer(t: Trouble) {
  return async (url: string, init: any) => {
    calls.push(`${init?.method ?? 'GET'} ${String(url).replace(/.*\/api\/v1/, '')}`);
    if (t.reply === 'good') return zuri.fetch(url, init);
    if (t.reply === 'gone') throw new TypeError('Network request failed');
    if (t.reply === 'never') {
      // The app's own time limit ends it, as on a phone.
      return new Promise((_, no) => init?.signal?.addEventListener('abort', () => no(Object.assign(new Error('Aborted'), { name: 'AbortError' }))));
    }
    const say = (status: number, body: unknown) => ({ ok: status < 300, status, headers: { get: () => null }, text: async () => JSON.stringify(body), json: async () => body, blob: async () => ({}) });
    if (t.reply === 'junk') return say(200, t.junk);
    if (t.reply === 'wifi') return { ...say(200, null), text: async () => '<!doctype html><title>Campus Wi-Fi</title>' };
    return say({ down: 503, error: 500, ended: 401 }[t.reply as 'down' | 'error' | 'ended'], { message: 'no' });
  };
}

class Caught extends React.Component<{ children: React.ReactNode; onError: (e: Error) => void }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() {
    return { bad: true };
  }
  componentDidCatch(e: Error) {
    this.props.onError(e);
  }
  render() {
    return this.state.bad ? null : this.props.children;
  }
}

async function wait(ms: number, step = 500) {
  for (let t = 0; t < ms; t += step) await act(async () => void (await jest.advanceTimersByTimeAsync(step)));
}

onePagePerTap(); // as the app does when it starts

let crash: string | null = null;
beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-10-05T08:00:00Z') });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'log').mockImplementation(() => {});
  (globalThis as any).WebSocket = class {
    send() {}
    close() {}
  };
});
afterEach(() => jest.useRealTimers());

async function open(name: string, t: Trouble) {
  crash = null;
  calls = [];
  mockRedirected = null;
  Object.values(mockRouter).forEach((f) => (f as jest.Mock).mockClear?.());
  mockParams = paramsFor(name, t.there !== false);
  if (t.now) jest.setSystemTime(new Date(t.now));
  zuri = new FakeZuri();
  emptyDisk();
  await AsyncStorage.clear();
  (globalThis as any).fetch = async (u: string, i: object) => zuri.fetch(u, i);
  await clearSession();
  if (!t.signedOut) {
    const signing = saveSession(zuri.tokens('ada'));
    await jest.advanceTimersByTimeAsync(300);
    await signing;
  }
  if (t.amount) await fillPhone('ada', t.amount, t.name ?? ((w, i) => `${w} ${i}`));
  (globalThis as any).fetch = answer(t);
  const Screen = require(`../app/${name}`).default as React.ComponentType;
  const view = await render(
    <ThemeProvider><NetworkProvider><ProgressProvider><ConversationsProvider><ResearchProvider><SessionProvider><SchoolWordsProvider><AcademicProvider><LecturesProvider><MaterialsProvider><PlannerProvider><FeedProvider><LecturerProvider><InstitutionProvider>
      <Caught onError={(e) => (crash = `${e.message} ${String(e.stack).split('\n').find((l) => /src.(app|components|hooks|context|utils|services)/.test(l))?.trim() ?? ''}`)}>
        <Screen />
      </Caught>
    </InstitutionProvider></LecturerProvider></FeedProvider></PlannerProvider></MaterialsProvider></LecturesProvider></AcademicProvider></SchoolWordsProvider></SessionProvider></ResearchProvider></ConversationsProvider></ProgressProvider></NetworkProvider></ThemeProvider>
  );
  await act(async () => mockNet({ isConnected: t.reply !== 'gone', isInternetReachable: t.reply !== 'gone', type: 'wifi' }));
  await wait(3000, 250);
  return view;
}

type Json = { type: string; props: Record<string, any>; children: (Json | string)[] | null };
const all = (n: any): Json[] => (n && typeof n === 'object' ? (Array.isArray(n) ? n.flatMap(all) : [n, ...(n.children ?? []).flatMap(all)]) : []);
const words = (n: any): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(words).join(' ') : n?.children ? n.children.map(words).join(' ') : '');

/** What is wrong with what is on the screen now, in a few words. */
function look(view: Awaited<ReturnType<typeof render>>, trouble: Trouble): string[] {
  const wrong: string[] = [];
  // Broken answers from Zuri itself may end on the app's own "Something went wrong · Try again" page (_layout.tsx).
  if (crash) return trouble.reply === 'junk' ? [] : [`crash: ${crash}`];
  const tree = view.toJSON();
  const text = words(tree).replace(/\s+/g, ' ').trim();
  const moved = mockRedirected || mockRouter.replace.mock.calls.length || mockRouter.back.mock.calls.length;
  if (!text && !moved) wrong.push('blank');
  if (/undefined|\bNaN\b|\[object Object\]|Invalid Date|\bnull\b/.test(text)) wrong.push(`shows "${/.{0,30}(undefined|\bNaN\b|\[object Object\]|Invalid Date|\bnull\b).{0,20}/.exec(text)![0]}"`);
  const nodes = all(tree);
  if (!moved && (nodes.some((n) => n.type === 'ActivityIndicator') || /^(Loading|Checking)[^.]*…$/.test(text))) wrong.push('still loading');
  const presses = nodes.filter((n) => n.props.accessible && n.props.onClick);
  if (!presses.length && !moved) wrong.push('no way on');
  for (const p of presses) if (!p.props.accessibilityLabel && !words(p).replace(/[\uE000-\uF8FF\s]/g, '')) wrong.push(`a button without a name`);
  return [...new Set(wrong)];
}

// Every kind of trouble takes minutes, so each pull request gets these; TROUBLE=all runs the lot.
const only = process.env.TROUBLE === 'all' ? undefined : (process.env.TROUBLE?.split('|') ?? ['no internet', 'the sign-in ended', 'far too much', 'two quick taps', 'odd typing']);
const screens = process.env.SCREEN ? [process.env.SCREEN] : SCREENS;
const part = process.env.PART?.split('/').map(Number);
const mine = part ? screens.filter((_, i) => i % part[1] === part[0]) : screens;
const report = (screen: string, trouble: string, wrong: string[]) => process.env.OUT && appendFileSync(process.env.OUT, `${JSON.stringify({ screen, trouble, wrong })}\n`);

const chosen = Object.entries(TROUBLE).filter(([k]) => !only || only.includes(k));
(chosen.length ? describe.each(chosen) : describe.skip.each([['none', {} as Trouble]] as [string, Trouble][]))('%s', (name, t) => {
  it.each(mine)('%s', async (screen) => {
    const view = await open(screen, t);
    let wrong = look(view, t);
    // Loading is fine at first, not for ever.
    if (wrong.length && !crash) {
      await wait(150_000, 5000);
      wrong = look(view, t);
    }
    await view.unmount();
    report(screen, name, wrong);
    expect(wrong).toEqual([]);
  }, 30_000);
});

/** What a press did: where it went and what it saved. Signing out and muting are the same done twice. */
const done = () => [
  ...(['push', 'replace', 'back', 'navigate'] as const).flatMap((k) => mockRouter[k].mock.calls.map((c: unknown[]) => `${k} ${JSON.stringify(c[0] ?? '')}`)),
  ...calls.filter((c) => /^(POST|PUT|DELETE)/.test(c) && !/sync|refresh|webhooks|presign|logout|mute/.test(c)),
];
const nameOf = (p: Json) => p.props.accessibilityLabel ?? words(p).replace(/[\uE000-\uF8FF]/g, '').trim().slice(0, 60);

/** Fingers slip and phones lag: a button pressed twice does its job once. */
describe(only && !only.includes('two quick taps') ? 'skipped' : 'two quick taps', () => {
  (only && !only.includes('two quick taps') ? it.skip : it).each(mine)('%s', async (screen) => {
    const wrong: string[] = [];
    let n = 1;
    for (let i = 0; i < n; i++) {
      const view = await open(screen, { reply: 'good', amount: 3 });
      const buttons = () => view.root ? view.root.queryAll((x: any) => typeof x.type === 'string' && x.props.accessible && x.props.onClick) : [];
      const all = buttons();
      n = Math.min(all.length, 40);
      const b = all[i];
      if (!b || b.props.accessibilityState?.disabled) {
        await view.unmount();
        continue;
      }
      const name = nameOf(view.root!.queryAll((x: any) => x === b).length ? (b as any) : b) || '?';
      const before = done().length;
      const event = { stopPropagation() {}, preventDefault() {}, nativeEvent: {} };
      await act(async () => {
        b.props.onClick(event);
      });
      await wait(60, 60);
      const again = buttons().find((x: any) => x === b);
      if (again && !again.props.accessibilityState?.disabled) await act(async () => void again.props.onClick(event));
      await wait(1500, 250);
      // Replacing a page with itself does no harm.
      const did = done().slice(before).filter((d) => !d.startsWith('replace '));
      const twice = [...new Set(did.filter((d, k) => did.indexOf(d) !== k))];
      if (crash) wrong.push(`${name}: crash ${crash}`);
      if (twice.length) wrong.push(`${name}: twice ${twice.join(', ')}`);
      await view.unmount();
    }
    report(screen, 'two quick taps', wrong);
    expect(wrong).toEqual([]);
  }, 60_000);
});

/** Boxes filled with nothing but spaces, with emoji and signs, and with far too much; then every button. */
const TYPED = ['   ', '👩🏽‍🎓 Ọmọ́lará <b> %s ${x} "\'\\\n0', 'long '.repeat(1000), '-1'];
describe('odd typing', () => {
  (only && !only.includes('odd typing') ? it.skip : it).each(mine)('%s', async (screen) => {
    const wrong: string[] = [];
    for (const typed of TYPED) {
      let n = 1;
      for (let i = 0; i < n; i++) {
        const view = await open(screen, { reply: 'good', amount: 3 });
        const all = (f: (p: any) => unknown) => (view.root ? view.root.queryAll((x: any) => typeof x.type === 'string' && !!f(x.props)) : []);
        const boxes = all((p) => p.onChangeText && p.editable !== false);
        for (const b of boxes) await act(async () => void b.props.onChangeText(typed));
        const buttons = boxes.length ? all((p) => p.accessible && p.onClick && !p.accessibilityState?.disabled) : [];
        n = Math.min(buttons.length, 25);
        if (buttons[i]) {
          await act(async () => void buttons[i].props.onClick({ stopPropagation() {}, preventDefault() {}, nativeEvent: {} }));
          await wait(1500, 250);
        }
        const said = /.{0,30}(undefined|\bNaN\b|\[object Object\]|Invalid Date)/.exec(words(view.toJSON()));
        if (crash) wrong.push(`${typed.slice(0, 8)}, button ${i}: crash ${crash}`);
        else if (said) wrong.push(`${typed.slice(0, 8)}, button ${i}: says ${said[0]}`);
        await view.unmount();
      }
    }
    report(screen, 'odd typing', wrong);
    expect(wrong).toEqual([]);
  }, 60_000);
});
