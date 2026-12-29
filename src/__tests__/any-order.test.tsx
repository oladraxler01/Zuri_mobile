/**
 * Everything a student can do to their courses, classes, files, lectures and deadlines, in random order, while
 * the connection comes and goes, Zuri goes down, sign-ins end and the app is closed. However it went, once things
 * are calm again: nothing they made is lost, nothing they deleted is back, nothing waits for ever, and nothing
 * went to someone else. A failure names its seed: run just that one with SEED=<n>.
 */
import React, { useEffect } from 'react';
import { AppState } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { FakeZuri } from './helpers/server';
import { disk, emptyDisk, uploads } from './helpers/files';
import { clearSession, currentUser, saveSession } from '@/services/api-client';
import { logout } from '@/services/auth-api';
import { NetworkProvider } from '@/context/network-context';
import { SessionProvider } from '@/context/session-context';
import { AcademicProvider, useAcademic } from '@/context/academic-context';
import { LecturesProvider, useLectures } from '@/context/lectures-context';
import { MaterialsProvider, useMaterials } from '@/context/materials-context';
import { PlannerProvider, usePlanner } from '@/context/planner-context';
import { RecordingSync } from '@/components/recording-sync';

let mockNet: (s: object) => void = () => {};
jest.mock('@react-native-community/netinfo', () => ({
  __esModule: true,
  default: {
    addEventListener: (fn: typeof mockNet) => {
      mockNet = fn;
      return () => {};
    },
  },
}));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn(), canGoBack: () => true } }));
jest.mock('expo-secure-store', () => {
  let v: string | null = null;
  return { getItemAsync: async () => v, setItemAsync: async (_: string, x: string) => void (v = x), deleteItemAsync: async () => void (v = null) };
});
jest.mock('@/services/notifications', () => ({ notifyLectureReady: jest.fn() }));
jest.mock('@/services/notification-api', () => ({ registerThisDevice: async () => 'unsupported', unregisterThisDevice: async () => {} }));
jest.mock('react-native-keyboard-controller', () => ({ KeyboardAwareScrollView: 'ScrollView' }));

/** Goes up when the app is closed: what it was waiting for never reaches it. */
let run = 0;
let zuri: FakeZuri;
let app: { academic: ReturnType<typeof useAcademic>; lectures: ReturnType<typeof useLectures>; files: ReturnType<typeof useMaterials>; planner: ReturnType<typeof usePlanner> };
const Probe = () => {
  const now = { academic: useAcademic(), lectures: useLectures(), files: useMaterials(), planner: usePlanner() };
  useEffect(() => {
    app = now;
  });
  return null;
};
let screen: Awaited<ReturnType<typeof render>> | null = null;
async function open() {
  screen = await render(
    <NetworkProvider>
      <SessionProvider>
        <AcademicProvider>
          <LecturesProvider>
            <MaterialsProvider>
              <PlannerProvider>
                <Probe />
                <RecordingSync />
              </PlannerProvider>
            </MaterialsProvider>
          </LecturesProvider>
        </AcademicProvider>
      </SessionProvider>
    </NetworkProvider>
  );
  await wait(500);
}
/** In small steps: React only draws between them, and the app acts on what it has drawn. */
async function wait(ms: number) {
  for (let gone = 0; gone < ms; ) {
    const step = Math.min(ms - gone, gone < 2000 ? 40 : gone < 30_000 ? 500 : 10_000);
    await act(async () => void (await jest.advanceTimersByTimeAsync(step)));
    gone += step;
  }
}

/** Live updates between devices, as far as this phone needs them: it hears "connected" and catches up. */
class Socket {
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: () => void;
  constructor() {
    setTimeout(() => (zuri.link === 'good' ? this.onopen?.() : this.onclose?.()), 100);
  }
  send() {
    if (zuri.link !== 'good') this.onclose?.();
  }
  close() {}
}

// The app listens for "back in front" from the moment it loads, and from its screens.
const appListeners = new Set((AppState.addEventListener as jest.Mock).mock.calls.map((c) => c[1] as (s: string) => void));
beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-10-05T08:00:00Z') });
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(AppState, 'addEventListener').mockImplementation(((_: string, fn: (s: string) => void) => {
    appListeners.add(fn);
    return { remove: () => appListeners.delete(fn) };
  }) as never);
  (globalThis as any).WebSocket = Socket;
  const whileOpen = <T,>(p: Promise<T>): Promise<T> => {
    const mine = run;
    const lost = () => Promise.reject(new TypeError('Network request failed'));
    return p.then((v) => (mine === run ? v : lost()), (e) => (mine === run ? Promise.reject(e) : lost()));
  };
  (globalThis as any).fetch = (u: string, i: object) => whileOpen(zuri.fetch(u, i));
  uploads.to = (u, b) => whileOpen(zuri.upload(u, b));
});

/** Repeatable "random" (mulberry32). */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** What this student should see at the end: what they made and didn't delete. */
interface Truth {
  courses: Set<string>;
  /** "code day" */
  classes: Set<string>;
  files: Set<string>;
  lectures: Set<string>;
  deadlines: Set<string>;
}
const truth = (): Truth => ({ courses: new Set(), classes: new Set(), files: new Set(), lectures: new Set(), deadlines: new Set() });
const onZuri = (user: string): Truth => {
  const a = zuri.account(user);
  return {
    courses: new Set(a.courses.map((c) => c.code)),
    classes: new Set(a.slots.map((s) => `${s.course_code} ${s.start_time}`)),
    files: new Set(a.files.filter((f) => /^file/.test(f.title) && f.processing_status !== 'pending').map((f) => f.title)),
    lectures: new Set(),
    deadlines: new Set(a.deadlines.filter((d) => !d.deleted_at).map((d) => d.title)),
  };
};
/** What is there twice shows twice to the student. */
const twice = () => {
  const seen = [
    ...app.academic.state.courses.map((c) => `course ${c.code}`),
    ...app.academic.state.timetable.map((t) => `class ${t.courseCode} ${t.startTime}`),
    ...app.files.materials.map((m) => `file ${m.analysis?.title ?? m.name}`).filter((x) => /^file file/.test(x)),
    ...app.planner.assessments.map((a) => a.title),
  ];
  return seen.filter((x, i) => seen.indexOf(x) !== i);
};
const onPhone = (): Truth => ({
  courses: new Set(app.academic.state.courses.map((c) => c.code)),
  classes: new Set(app.academic.state.timetable.map((t) => `${t.courseCode} ${t.startTime.slice(0, 2).replace('12', '00')}:${t.startTime.slice(3, 5)}:00`)),
  files: new Set(app.files.materials.map((m) => m.analysis?.title ?? m.name.replace(/\.pdf$/, '')).filter((n) => /^file/.test(n))),
  lectures: new Set(app.lectures.lectures.map((l) => l.id)),
  deadlines: new Set(app.planner.assessments.map((a) => a.title)),
});
const plain = (t: Truth) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, [...(v as Set<string>)].sort()]));

const LINKS = ['good', 'gone', 'down', 'loses-answers'] as const;
const setLink = (l: (typeof LINKS)[number]) =>
  act(async () => {
    zuri.link = l;
    mockNet({ isConnected: l !== 'gone', isInternetReachable: l !== 'gone', type: 'wifi' });
  });

async function story(seed: number, steps: number): Promise<string[]> {
  const roll = dice(seed);
  const pick = <T,>(list: T[]): T | undefined => list[Math.floor(roll() * list.length)];
  const log: string[] = [];
  let n = 0;
  let user = 'ada';
  let me = truth();
  let shared = false; // more than one student has used this phone
  const made: Record<string, Set<string>> = { ada: new Set(), bola: new Set() };
  zuri = new FakeZuri();
  emptyDisk();
  await require('@react-native-async-storage/async-storage').clear();
  await clearSession();
  await open();
  await setLink('good');
  await act(async () => void (await saveSession(zuri.tokens(user))));
  await wait(1000);

  const back = async (who: string) => {
    let swapped = false;
    if (who !== user) {
      swapped = shared = true;
      user = who;
    }
    await act(async () => {
      const signingIn = saveSession(zuri.tokens(who));
      await jest.advanceTimersByTimeAsync(500);
      await signingIn;
    });
    // What hadn't reached Zuri went with the phone's copy; what was on its way then has arrived by now.
    if (swapped) me = onZuri(who);
  };

  const doing: Record<string, () => Promise<unknown> | void> = {
    'add course': () => act(async () => {
      const code = `${pick(['CSC', 'MTH', 'OWN', 'BAD'])} ${100 + n++}`;
      me.courses.add(code);
      made[user].add(code);
      app.academic.addCourse({ code, title: code, units: 3 });
    }),
    'remove course': () => act(async () => {
      const c = pick(app.academic.state.courses);
      if (!c) return;
      me.courses.delete(c.code);
      [...me.classes].filter((x) => x.startsWith(c.code)).forEach((x) => me.classes.delete(x));
      app.academic.removeCourse(c.id);
    }),
    'add the course back': () => act(async () => {
      const code = 'CSC 999';
      if (app.academic.state.courses.some((c) => c.code === code)) return;
      me.courses.add(code);
      made[user].add(code);
      app.academic.addCourse({ code, title: code, units: 3 });
    }),
    'add class': () => act(async () => {
      const c = pick(app.academic.state.courses);
      if (!c) return;
      const h = String(1 + (n % 11)).padStart(2, '0');
      const m = String(n++ % 60).padStart(2, '0');
      me.classes.add(`${c.code} ${h}:${m}:00`);
      app.academic.addTimetableSlot({ courseId: c.id, courseCode: c.code, day: 'Mon', startTime: `${h}:${m} AM`, endTime: '11:59 AM', venue: 'LT1' });
    }),
    'remove class': () => act(async () => {
      const t = pick(app.academic.state.timetable);
      if (!t) return;
      me.classes.delete(`${t.courseCode} ${t.startTime.slice(0, 5)}:00`);
      app.academic.removeTimetableSlot(t.id);
    }),
    'add file': () => act(async () => {
      const name = `file${n++}`;
      disk.set(`file:///pick/${name}.pdf`, 'pdf');
      me.files.add(name);
      made[user].add(name);
      app.files.addMaterial({ uri: `file:///pick/${name}.pdf`, name: `${name}.pdf`, mimeType: 'application/pdf', category: 'other', visibility: 'private' });
    }),
    'delete file': () => act(async () => {
      const m = pick(app.files.materials.filter((x) => /^file/.test(x.name)));
      if (!m) return;
      me.files.delete(m.name.replace(/\.pdf$/, ''));
      app.files.deleteMaterial(m.id);
    }),
    'record a lecture': () => act(async () => {
      const words = 'the quick brown fox jumps over the lazy dog '.repeat(5);
      const saving = app.lectures.saveRecording({ courseCode: 'CSC 301', courseTitle: 'Algorithms', durationSeconds: 60, liveTranscript: [{ start: 0, end: 60, text: words }] });
      await jest.advanceTimersByTimeAsync(50);
      me.lectures.add(await saving);
    }),
    'delete lecture': () => act(async () => {
      const l = pick(app.lectures.lectures);
      if (!l) return;
      me.lectures.delete(l.id);
      app.lectures.deleteLecture(l.id);
    }),
    'add deadline': () => act(async () => {
      const title = `due${n++}`;
      me.deadlines.add(title);
      made[user].add(title);
      app.planner.addAssessment({ kind: 'assignment', courseId: '', courseCode: '', title, dueAt: '2026-11-01T10:00:00Z' });
    }),
    'delete deadline': () => act(async () => {
      const a = pick(app.planner.assessments);
      if (!a) return;
      me.deadlines.delete(a.title);
      app.planner.deleteAssessment(a.id);
    }),
    'connection changes': () => setLink(pick([...LINKS])!),
    'connection returns': () => setLink('good'),
    'sign-in ended on Zuri': () => zuri.endSignIns(user),
    'sign out': () => act(async () => {
      const out = logout();
      await jest.advanceTimersByTimeAsync(300);
      await out;
    }),
    'sign in again': () => back(user),
    'someone else signs in': () => back(user === 'ada' ? 'bola' : 'ada'),
    'close and open the app': async () => {
      run++;
      await screen!.unmount();
      await open();
    },
    'come back to the app': () => act(async () => appListeners.forEach((f) => f('active'))),
    'time passes': () => wait(20_000),
    'a while passes': () => wait(16 * 60_000),
  };
  // Making things happens more than losing sign-ins.
  const often = ['add course', 'add class', 'add file', 'record a lecture', 'add deadline', 'connection changes', 'connection returns', 'time passes'];
  const names = [...Object.keys(doing), ...often];
  for (let i = 0; i < steps; i++) {
    const what = pick(names)!;
    log.push(what);
    await doing[what]();
    if (what === 'connection changes') log[log.length - 1] += `: ${zuri.link}`;
    // Sometimes the next thing happens before this one has finished.
    await wait(pick([0, 10, 60, 150, 1000, 5000])!);
    // Signed out, a student sees the sign-in page and can't do anything else.
    if (!currentUser() && roll() < 0.8) {
      log.push(`(${user} signs in)`);
      await back(user);
    }
  }
  // Calm.
  await setLink('good');
  for (let i = 0; i < 2; i++) {
    // The app may only now find out that the sign-in ended, and ask for it.
    if (!currentUser()) await back(user);
    await act(async () => appListeners.forEach((f) => f('active')));
    await wait(5 * 60_000);
  }

  const wrong: string[] = [];
  const check = (name: string, got: unknown, want: unknown) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${name}: has ${JSON.stringify(got)}, should have ${JSON.stringify(want)}`);
  };
  check('phone', plain(onPhone()), plain(me));
  const server = plain(onZuri(user));
  // Every account only ever has what its own student made there.
  for (const who of ['ada', 'bola'] as const) {
    const a = zuri.account(who);
    const strange = [...a.courses.map((c) => c.code), ...a.deadlines.map((d) => d.title), ...a.files.map((f) => f.title).filter((t) => /^file/.test(t))].filter((x) => !made[who].has(x));
    check(`${who} got someone else's`, strange, []);
  }
  // Zuri refuses a "BAD" course for good: it stays on the phone. The school's own courses can't be
  // taken off there, only hidden here (their classes do go).
  const refused = (x: string) => !x.startsWith('BAD');
  server.courses = server.courses.filter((c) => /^OWN/.test(c) || me.courses.has(c));
  check('zuri', { ...server, lectures: 0 }, { ...plain(me), courses: [...me.courses].filter(refused).sort(), classes: [...me.classes].filter(refused).sort(), lectures: 0 });
  const stuck = [...app.lectures.lectures, ...app.files.materials].filter((x) => x.status !== 'ready').map((x) => `${x.id} ${x.status} ${x.error ?? ''}`);
  check('stuck', stuck, []);
  check('twice', twice(), []);
  const asFiles = app.files.materials.filter((m) => app.lectures.lectures.some((l) => l.serverId === m.serverId));
  check('lectures among the files', asFiles.map((m) => m.id), []);
  const leftovers = zuri.account(user).files.filter((f) => /transcript/.test(f.title) && f.processing_status !== 'pending').length;
  if (leftovers > me.lectures.size && !shared) wrong.push(`zuri keeps ${leftovers} transcripts of ${me.lectures.size} lectures`);
  await act(async () => void (await clearSession()));
  await wait(1000);
  await screen!.unmount();
  return wrong.length ? [`seed ${seed}`, ...wrong, `after: ${log.join(' > ')}`] : [];
}

const only = process.env.SEED ? [Number(process.env.SEED)] : null;
const FROM = Number(process.env.FROM ?? 1);
const COUNT = Number(process.env.STORIES ?? 40);
it.each(only ?? Array.from({ length: COUNT }, (_, i) => FROM + i))('story %i ends well', async (seed) => {
  expect(await story(seed, 25)).toEqual([]);
}, 60_000);

describe('things only Zuri has', () => {
  const words = 'the quick brown fox jumps over the lazy dog '.repeat(5);
  const start = async () => {
    zuri = new FakeZuri();
    emptyDisk();
    await act(async () => {
      const signingIn = saveSession(zuri.tokens('chidi'));
      await jest.advanceTimersByTimeAsync(500);
      await signingIn;
    });
    await open();
  };
  const record = (said: string, courseCode = 'CSC 301') => act(async () => {
    const saving = app.lectures.saveRecording({ courseCode, courseTitle: 'Algorithms', durationSeconds: 60, liveTranscript: [{ start: 0, end: 60, text: said }] });
    await jest.advanceTimersByTimeAsync(50);
    await saving;
  });
  const lecture = () => app.lectures.lectures[0];
  afterEach(async () => {
    await act(async () => void (await clearSession()));
    await wait(1000);
    await screen!.unmount();
  });

  it('the day’s AI is used up while notes are made: the words are kept, and the notes come when asked again', async () => {
    await start();
    zuri.aiSays = [429, { error: 'daily AI quota exceeded' }];
    await record(words);
    await wait(20_000);
    expect(lecture()).toMatchObject({ status: 'ready', analysis: { transcript: [{ text: words }] } });
    expect(lecture().analysis!.notesPending).toMatch(/^Your transcript is saved/);
    expect(lecture().analysis!.notesPending).not.toMatch(/429|quota exceeded/);
    zuri.aiSays = null;
    await act(async () => app.lectures.retryProcessing(lecture().id));
    await wait(20_000);
    expect(lecture().analysis).toMatchObject({ summary: 'Short.', questions: [{ question: 'Q' }] });
    expect(lecture().analysis!.notesPending).toBeUndefined();
  });

  it('almost nothing was said: no made-up notes or quiz, and it says why', async () => {
    await start();
    await record('Good morning class.');
    await wait(20_000);
    expect(lecture()).toMatchObject({ status: 'ready', analysis: { questions: [], flashcards: [] } });
    expect(lecture().analysis!.notesPending).toMatch(/too short/);
  });

  it('the course is removed while its lecture is being read: the lecture still gets its notes', async () => {
    await start();
    let id = '';
    await act(async () => void (id = app.academic.addCourse({ code: 'CSC 301', title: 'Algorithms', units: 3 })));
    await wait(1000);
    await record(words);
    await wait(100);
    await act(async () => app.academic.removeCourse(id));
    await wait(20_000);
    expect(app.academic.state.courses).toEqual([]);
    expect(lecture()).toMatchObject({ status: 'ready', courseCode: 'CSC 301', analysis: { summary: 'Short.' } });
  });

  it('two phones, both changed while this one was offline: both end the same', async () => {
    await start();
    const add = (title: string) => act(async () => void app.planner.addAssessment({ kind: 'test', courseId: 'c', courseCode: 'CSC 301', title, dueAt: '2026-11-01T09:00:00.000Z' }));
    await add('kept');
    await add('deleted on the other phone');
    await wait(5000);
    zuri.link = 'gone';
    await act(async () => mockNet({ isConnected: false, isInternetReachable: false }));
    await add('made here offline');
    const there = zuri.account('chidi').deadlines;
    const later = () => new Date().toISOString();
    Object.assign(there.find((d) => d.title === 'deleted on the other phone')!, { deleted_at: later(), updated_at: later() });
    there.push({ id: 'due_x', client_id: 'x', kind: 'exam', course_code: 'CSC 301', title: 'made there', due_at: '2026-11-02T09:00:00Z', status: 'todo', steps: [], created_at: later(), updated_at: later() });
    await wait(3000);
    zuri.link = 'good';
    await act(async () => mockNet({ isConnected: true, isInternetReachable: true }));
    await wait(120_000);
    const want = ['kept', 'made here offline', 'made there'];
    expect(app.planner.assessments.map((a) => a.title).sort()).toEqual(want);
    expect(there.filter((d) => !d.deleted_at).map((d) => d.title).sort()).toEqual(want);
  });
});
