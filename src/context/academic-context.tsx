import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { withoutOldDefaults } from '@/utils/old-defaults';
import { loadJSON, saveJSON, STORAGE_KEYS } from '@/utils/storage';
import { onReset } from '@/utils/reset';
import { isBackendConfigured } from '@/services/api-config';
import { FEATURES } from '@/constants/features';
import { useSession } from '@/context/session-context';
import { isLockedRole } from '@/services/account-role';
import { ApiError, currentUser, isRefused, loadAuth, onAuthChange, sameStudent } from '@/services/api-client';
import { useKeepTrying } from '@/hooks/use-keep-trying';
import { createProfileAdapter, profileSync, PROFILE_KEY, SYNCED_FIELDS, type ProfileDetails } from '@/services/phase3/profile';
import { announceChange, onRemoteChange } from '@/services/device-sync';
import { askFlag, isOn, loadFlags } from '@/services/feature-flags';
import { archiveAcademicCourse, createAcademicCourse, deleteTimetableSlot } from '@/services/academic-api';
import {
  actOnIntervention,
  createPersonalCourse,
  createTimetableSlot,
  dismissIntervention,
  enrollCourse,
  getEnrolledCourses,
  getNextClass,
  getPersonalCourses,
  getStudyStats,
  getTimetable,
  getTodayTimeline,
  getWeakTopics,
  recordLearningSignal,
  updateNotificationPreferences,
  type AcademicEventDTO,
  type AcademicTimetableEntry,
  type CourseSyllabusTopic,
  type LearningSignalType,
  type LectureDTO,
  type NextClassResponse,
  type StudyStatsDTO,
  type TodayTimelineResponse,
  type WeakTopicDTO,
} from '@/services/academic-api';
import type { TimetableImportResult } from '@/services/timetable-import-api';
import { cleanVenue } from '@/utils/timetable-import';

export interface CourseItem {
  id: string;
  code: string;
  title: string;
  units: number;
  lecturer?: string;
  color?: string;
  /** The course's id on the server, once it's saved there. */
  serverId?: string;
  /** The student renamed it or set the lecturer on this phone: keep their words over the server's. */
  editedLocally?: boolean;
  /** Added on this phone and not on the server yet. */
  pendingSync?: boolean;
  /** Sent to Zuri at least once: without an answer it may be there all the same. */
  sent?: boolean;
  /**
   * true: in the institution's catalogue (academic service), so its classes,
   * mastery and study partner live on the server too.
   * false: the student's own course; its classes stay on the phone.
   */
  catalogue?: boolean;
  /**
   * true: saved in the academic service (catalogue enrolment, or a private course
   * when the "onboarding_v1" flag is on), so its classes are saved on the server too.
   */
  onAcademic?: boolean;
  /** Set once the move into the academic service has been tried (so it isn't retried every sync). */
  academicTried?: boolean;
  /** From the server's course catalogue, when it has them. */
  syllabus?: CourseSyllabusTopic[];
  lectures?: LectureDTO[];
  events?: AcademicEventDTO[];
}

export interface TimetableSlot {
  id: string;
  courseId: string;
  courseCode: string;
  day: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
  startTime: string; // e.g. "09:00 AM"
  endTime: string;   // e.g. "11:00 AM"
  venue: string;     // e.g. "Lecture Theatre B"
  /** Online class link (Google Meet, Zoom or Teams), for classes held online. */
  meetingUrl?: string;
  serverId?: string;
  pendingSync?: boolean;
  /** Sent to Zuri at least once: without an answer it may be there all the same. */
  sent?: boolean;
}

export interface SemesterGoal {
  id: string;
  text: string;
  done: boolean;
  /** The goal's id in the account (/analytics/goals), once saved there. */
  serverId?: string;
}

export interface StudentPreferences {
  targetGpa: string;
  /** items per personalised study session */
  sessionSize: number;
  preferredStudyTime: 'morning' | 'afternoon' | 'evening';
  /** 'standard' = 16 kHz mono (smaller, ideal for transcription); 'high' = 44.1 kHz */
  recordingQuality: 'standard' | 'high';
  /** keep lecture audio after processing (off = delete audio to save space; transcript stays) */
  keepAudio: boolean;
  /** upload recordings on Wi-Fi only (off = mobile data too) */
  uploadOnWifiOnly: boolean;
  /** Record audio only, so it carries on with the phone locked; no live text meanwhile (missing: off). */
  recordLocked?: boolean;
  /** how much Ask Zuri shows per answer */
  aiAnswerStyle: 'concise' | 'detailed';
  /** use your activity to personalise recommendations */
  aiPersonalise: boolean;
  weeklyStudyHours: number;
  lectureReminders: boolean;
  reminderLeadMinutes: number; // 15, 30, 45
  examCountdown: boolean;
  assignmentAlerts: boolean;
  /** A daily "reading time" reminder from the study plan. */
  studyReminders?: boolean;
  /** Hour of the day (0-23) for the reading-time reminder. */
  studyReminderHour?: number;
  /** How much Zuri reaches out on its own (missing: full). */
  companionLevel?: 'full' | 'light' | 'off';
  /** "Is this class holding?" (missing: on). */
  classCheckIns?: boolean;
}

type Unsure = { course: CourseItem } | { slot: TimetableSlot; courseServerId: string };

export interface StudentAcademicState {
  /** Name entered at sign-up; empty until set */
  studentName: string;
  /** Email used at sign-up */
  email: string;
  goals: SemesterGoal[];
  /** Matriculation / student ID number, used for student verification */
  matricNumber: string;
  verification: 'unverified' | 'pending' | 'verified';
  faculty: string;
  university: string;
  department: string;
  level: string; // "100L", "200L", "300L", "400L", "500L"
  semester: 'First Semester' | 'Second Semester';
  courses: CourseItem[];
  timetable: TimetableSlot[];
  preferences: StudentPreferences;
  /**
   * Server courses / slots removed on this phone. The API has no delete yet,
   * so these are skipped when syncing instead of coming back.
   */
  hiddenServerIds?: string[];
  /** Taken off on the phone, still to be taken off on the server (courses are archived there). */
  removals?: { kind: 'course' | 'slot'; serverId: string }[];
  /**
   * Taken off after being sent without an answer (bad signal), so nobody knows whether Zuri has them. They are
   * sent once more: Zuri answers a repeat with the one it has, and that one is then taken off too.
   */
  unsure?: Unsure[];
}

/**
 * - local: not signed in (or no server set up), everything stays on the phone
 * - syncing / synced: talking to the server / last sync worked
 * - offline: couldn't reach the server; tries again on the next sync
 * - error: the server answered with an error
 */
export type AcademicSyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error';

export interface AcademicSyncState {
  status: AcademicSyncStatus;
  error?: string;
  lastSyncedAt?: number;
}

interface AcademicContextType {
  state: StudentAcademicState;
  /** true once saved data has been read from the device */
  hydrated: boolean;
  setAcademicInfo: (info: {
    studentName?: string;
    email?: string;
    goals?: SemesterGoal[];
    matricNumber?: string;
    verification?: 'unverified' | 'pending' | 'verified';
    faculty?: string;
    university?: string;
    department?: string;
    level?: string;
    semester?: 'First Semester' | 'Second Semester';
  }) => void;
  addCourse: (course: Omit<CourseItem, 'id'>) => string;
  removeCourse: (id: string) => void;
  addTimetableSlot: (slot: Omit<TimetableSlot, 'id'>) => void;
  removeTimetableSlot: (id: string) => void;
  /** Set a course's full name and lecturer. */
  editCourse: (id: string, patch: { title?: string; lecturer?: string }) => void;
  /** Change a class's course, day, time or venue. */
  updateTimetableSlot: (id: string, patch: Partial<Omit<TimetableSlot, 'id'>>) => void;
  setTimetableSlots: (slots: TimetableSlot[]) => void;
  /**
   * Take in a timetable import the server just saved (POST /timetable/import/confirm).
   * With replaceExisting, the phone's other classes for those courses are dropped too.
   */
  applyTimetableImport: (result: TimetableImportResult, replaceExisting: boolean) => void;
  updatePreferences: (prefs: Partial<StudentPreferences>) => void;

  // Server sync (no-ops while signed out)
  sync: AcademicSyncState;
  /** Pull courses, timetable, today's timeline and stats; push anything added offline. */
  syncFromServer: () => Promise<void>;
  todayTimeline: TodayTimelineResponse | null;
  nextClass: NextClassResponse | null;
  studyStats: StudyStatsDTO | null;
  /** Weak topics for the first course, from the server's mastery model. */
  weakTopics: WeakTopicDTO[];
  actOnTimelineCard: (id: string) => Promise<void>;
  dismissTimelineCard: (id: string) => Promise<void>;
  /** Report one quiz / review / question result (best effort). */
  submitLearningSignal: (signal: {
    courseId: string;
    topic: string;
    subtopic: string;
    signalType: LearningSignalType;
    score: number;
    maxScore: number;
  }) => Promise<void>;
}

/**
 * The demo courses and timetable that earlier versions showed every new student.
 * New installs start empty (courses come from onboarding or the server). Saved
 * copies from older installs are removed on load (see the load step below),
 * unless the student saved one to the server as a real course.
 */
const DEFAULT_COURSES: CourseItem[] = [
  { id: '1', code: 'CSC 201', title: 'Data Structures & Algorithms', units: 3 },
  { id: '2', code: 'CSC 205', title: 'Operating Systems Architecture', units: 3 },
  { id: '3', code: 'MTH 201', title: 'Mathematical Methods & Linear Algebra', units: 3 },
  { id: '4', code: 'GET 203', title: 'Engineering Mathematics II', units: 2 },
];

const DEFAULT_TIMETABLE: TimetableSlot[] = [
  { id: 's1', courseId: '1', courseCode: 'CSC 201', day: 'Mon', startTime: '09:00 AM', endTime: '11:00 AM', venue: 'Faculty Lab 2' },
  { id: 's2', courseId: '2', courseCode: 'CSC 205', day: 'Mon', startTime: '01:00 PM', endTime: '03:00 PM', venue: 'LT B' },
  { id: 's3', courseId: '3', courseCode: 'MTH 201', day: 'Wed', startTime: '10:00 AM', endTime: '12:00 PM', venue: 'Auditorium 1' },
  { id: 's4', courseId: '1', courseCode: 'CSC 201', day: 'Thu', startTime: '02:00 PM', endTime: '04:00 PM', venue: 'Faculty Lab 2' },
  { id: 's5', courseId: '4', courseCode: 'GET 203', day: 'Fri', startTime: '08:00 AM', endTime: '10:00 AM', venue: 'Engineering Hall 3' },
];

const isDemoCourse = (c: CourseItem) => DEFAULT_COURSES.some((d) => d.id === c.id && d.code === c.code);
const isDemoSlot = (t: TimetableSlot) => DEFAULT_TIMETABLE.some((d) => d.id === t.id && d.courseCode === t.courseCode);

const initialState: StudentAcademicState = {
  studentName: '',
  email: '',
  goals: [],
  matricNumber: '',
  verification: 'unverified',
  // Blank until the student says: sign-up doesn't ask.
  faculty: '',
  university: '',
  department: '',
  level: '',
  semester: 'First Semester',
  courses: [],
  timetable: [],
  preferences: {
    targetGpa: '4.50+ (First Class)',
    sessionSize: 8,
    preferredStudyTime: 'evening',
    recordingQuality: 'standard',
    keepAudio: true,
    uploadOnWifiOnly: true,
    aiAnswerStyle: 'detailed',
    aiPersonalise: true,
    weeklyStudyHours: 16,
    lectureReminders: true,
    reminderLeadMinutes: 15,
    examCountdown: true,
    assignmentAlerts: true,
    studyReminders: true,
    studyReminderHour: 19,
  },
};

// ─── Server ⇄ app mapping ─────────────────────────────────────────

const COURSE_COLORS = ['#2c3930', '#735c00', '#17231b', '#546257'];
const DAYS: TimetableSlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const normCode = (code: string) => code.replace(/\s+/g, '').toUpperCase();

/** "14:05:00" → "02:05 PM" */
function to12h(t: string): string {
  const m = t.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return t;
  const h = parseInt(m[1], 10);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${m[2]} ${h >= 12 ? 'PM' : 'AM'}`;
}

/** "02:05 PM" → "14:05:00" */
function to24h(t: string): string {
  const m = t.trim().match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
  if (!m) return '09:00:00';
  let h = parseInt(m[1], 10);
  const ap = m[3]?.toUpperCase();
  if (ap === 'PM' && h < 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${m[2]}:00`;
}

function semesterCode(semester: StudentAcademicState['semester']): string {
  // The academic year starts in September: Sept 2026 → "2026/2027".
  const now = new Date();
  const start = now.getMonth() >= 8 ? now.getFullYear() : now.getFullYear() - 1;
  return `${start}/${start + 1}_${semester === 'Second Semester' ? 'SECOND' : 'FIRST'}`;
}

type Removal = NonNullable<StudentAcademicState['removals']>[number];

/** The same class, whoever gave it its id. */
const slotKey = (course: string | undefined, t: Pick<TimetableSlot, 'day' | 'startTime' | 'endTime'>) =>
  `${course} ${t.day} ${to24h(t.startTime)} ${to24h(t.endTime)}`;

const unsureId = (u: Unsure) => ('course' in u ? u.course.id : u.slot.id);

/** Removed on the phone while it was being saved on the server: it must not come back, and goes there too. */
function takenOff(prev: StudentAcademicState, id: string, serverId: string, kind?: Removal['kind']): StudentAcademicState {
  const next = { ...prev, unsure: prev.unsure?.filter((u) => unsureId(u) !== id) };
  // Still here under the server's id (a sync got there first), or added again since: not removed at all.
  if ([...prev.courses, ...prev.timetable].some((x) => x.serverId === serverId)) return next;
  return {
    ...next,
    hiddenServerIds: [...(prev.hiddenServerIds ?? []), serverId],
    removals: kind ? [...(prev.removals ?? []), { kind, serverId }] : prev.removals,
  };
}

/** Everything to remember about courses and classes that are taken off, so they go on Zuri too and stay away. */
function forget(prev: StudentAcademicState, courses: CourseItem[], slots: TimetableSlot[]) {
  const ids = [...courses, ...slots].map((x) => x.serverId).filter((x): x is string => !!x);
  // A private academic course is archived on the server (it can be restored there), with its classes. The
  // school's own can't be, so its classes come off this student's timetable instead.
  const archived = new Set(courses.filter((c) => c.serverId && c.onAcademic && !c.catalogue).map((c) => c.id));
  const loose = slots.filter((t) => !archived.has(t.courseId));
  const removals: Removal[] = [
    ...courses.filter((c) => archived.has(c.id)).map((c) => ({ kind: 'course' as const, serverId: c.serverId! })),
    ...loose.flatMap((t) => (t.serverId ? [{ kind: 'slot' as const, serverId: t.serverId }] : [])),
  ];
  const unanswered = (x: { sent?: boolean; serverId?: string; pendingSync?: boolean }) => x.sent && !x.serverId && x.pendingSync;
  const unsure: Unsure[] = [
    ...courses.filter(unanswered).map((course) => ({ course })),
    ...loose.filter(unanswered).flatMap((slot) => {
      const courseServerId = prev.courses.find((c) => c.id === slot.courseId)?.serverId;
      return courseServerId ? [{ slot, courseServerId }] : [];
    }),
  ];
  return {
    hiddenServerIds: [...(prev.hiddenServerIds ?? []), ...ids],
    removals: [...(prev.removals ?? []), ...removals],
    unsure: [...(prev.unsure ?? []), ...unsure],
  };
}

const signedIn = () => isBackendConfigured && !!currentUser();

const AcademicContext = createContext<AcademicContextType | undefined>(undefined);

export function AcademicProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<StudentAcademicState>(initialState);
  const [hydrated, setHydrated] = useState(false);
  const [sync, setSync] = useState<AcademicSyncState>({ status: 'local' });
  const [todayTimeline, setTodayTimeline] = useState<TodayTimelineResponse | null>(null);
  const [nextClass, setNextClass] = useState<NextClassResponse | null>(null);
  const [studyStats, setStudyStats] = useState<StudyStatsDTO | null>(null);
  const [weakTopics, setWeakTopics] = useState<WeakTopicDTO[]>([]);

  // Students only: a lecturer, school or parent account never sends or loads student data.
  const session = useSession();
  const paused = FEATURES.studentOnlyLaunch && (!session.hydrated || isLockedRole(session.role));
  const canSync = hydrated && !paused;

  // Async sync code reads the latest state through this ref.
  const stateRef = useRef(state);
  stateRef.current = state;

  // "Delete all my data" empties this store.
  useEffect(
    () =>
      onReset(() => {
        // At once, not at the next draw: the next student's sign-in starts sending straight after this.
        stateRef.current = initialState;
        setState(initialState);
        setSync({ status: 'local' });
        setTodayTimeline(null);
        setNextClass(null);
        setStudyStats(null);
        setWeakTopics([]);
      }),
    []
  );

  // Restore saved courses, timetable and preferences, then keep them saved.
  useEffect(() => {
    loadJSON<StudentAcademicState>(STORAGE_KEYS.academic).then((saved) => {
      if (saved) {
        // Courses and classes saved before server sync existed are uploaded too
        // (the built-in demo ones from older versions are dropped).
        setState({
          ...initialState,
          ...withoutOldDefaults(saved),
          courses: (saved.courses ?? initialState.courses)
            .filter((c) => c.serverId || !isDemoCourse(c))
            .map((c) => (c.serverId || c.pendingSync !== undefined ? c : { ...c, pendingSync: true })),
          timetable: (saved.timetable ?? initialState.timetable)
            .filter((t) => t.serverId || !isDemoSlot(t))
            .map((t) => ({ ...t, venue: cleanVenue(t.venue) }))
            .map((t) => (t.serverId || t.pendingSync !== undefined ? t : { ...t, pendingSync: true })),
          preferences: { ...initialState.preferences, ...saved.preferences },
        });
      }
      setHydrated(true);
    });
  }, []);

  useEffect(() => {
    if (hydrated) saveJSON(STORAGE_KEYS.academic, state);
  }, [state, hydrated]);

  // ─── Push: courses and slots added on the phone go to the server ───

  /** Save one course on the server: catalogue enrolment first, else a custom course. */
  const pushCourse = useCallback(async (course: CourseItem) => {
    const check = sameStudent();
    let patch: Partial<CourseItem>;
    try {
      const d = await enrollCourse(course.code, semesterCode(stateRef.current.semester));
      patch = { serverId: d.id, catalogue: true, onAcademic: true, syllabus: d.syllabus, lectures: d.lectures, events: d.events };
    } catch (e) {
      if (!isRefused(e)) throw e; // not an answer to "is it the school's course?": try later
      const phase1 = await askFlag('onboarding_v1');
      check();
      if (phase1) {
        // Phase 1: a private course in the academic service, so its classes, reminders and prep work too.
        const level = parseInt(stateRef.current.level, 10);
        const { course: d, catalogue } = await createAcademicCourse({
          code: course.code,
          title: course.title,
          credit_units: course.units || undefined,
          ...(Number.isFinite(level) ? { level } : {}),
          client_id: course.id,
        });
        patch = { serverId: d.id, catalogue, onAcademic: true, syllabus: d.syllabus ?? undefined };
      } else {
        // Not in the institution's catalogue: save it as the student's own course (content service).
        const created = await createPersonalCourse({
          name: course.title,
          code: course.code,
          description: course.lecturer ? `Lecturer: ${course.lecturer}` : undefined,
        });
        patch = { serverId: created.id, catalogue: false, onAcademic: false };
      }
    }
    check();
    setState((prev) => {
      if (prev.courses.some((c) => c.id === course.id)) {
        return {
          ...prev,
          // Taken off before and added again: it's wanted now, so the next sync mustn't leave it out.
          hiddenServerIds: prev.hiddenServerIds?.filter((x) => x !== patch.serverId),
          removals: prev.removals?.filter((r) => r.serverId !== patch.serverId),
          courses: prev.courses.map((c) => (c.id === course.id ? { ...c, ...patch, pendingSync: false } : c)),
        };
      }
      return takenOff(prev, course.id, patch.serverId!, patch.onAcademic && !patch.catalogue ? 'course' : undefined);
    });
  }, []);

  const pushSlot = useCallback(async (slot: TimetableSlot, courseServerId: string) => {
    const check = sameStudent();
    const created = await createTimetableSlot({
      course_id: courseServerId,
      day_of_week: slot.day === 'Sun' ? 0 : DAYS.indexOf(slot.day) + 1, // server: 0 = Sunday, 1 = Monday
      start_time: to24h(slot.startTime),
      end_time: to24h(slot.endTime),
      venue: slot.venue,
      // Sent once the server knows the field (online classes, flag online_classes_v1).
      ...(slot.meetingUrl && isOn('online_classes_v1') ? { meeting_url: slot.meetingUrl } : {}),
    }, slot.id);
    check();
    setState((prev) => {
      if (!prev.timetable.some((t) => t.id === slot.id)) return takenOff(prev, slot.id, created.id, 'slot');
      // A sync may have brought the same class in already.
      const twice = prev.timetable.some((t) => t.id !== slot.id && t.serverId === created.id);
      return {
        ...prev,
        timetable: twice
          ? prev.timetable.filter((t) => t.id !== slot.id)
          : prev.timetable.map((t) => (t.id === slot.id ? { ...t, serverId: created.id, pendingSync: false } : t)),
      };
    });
  }, []);

  /** Stop retrying: the server refused it, so it stays on this phone only. */
  const keepLocal = useCallback((kind: 'courses' | 'timetable', id: string) => {
    setState((prev) =>
      kind === 'courses'
        ? { ...prev, courses: prev.courses.map((c) => (c.id === id ? { ...c, pendingSync: false } : c)) }
        : { ...prev, timetable: prev.timetable.map((t) => (t.id === id ? { ...t, pendingSync: false } : t)) }
    );
  }, []);

  const markSent = useCallback((id: string) => {
    const mark = <T extends { id: string; sent?: boolean }>(list: T[]) => list.map((x) => (x.id === id && !x.sent ? { ...x, sent: true } : x));
    setState((prev) => ({ ...prev, courses: mark(prev.courses), timetable: mark(prev.timetable) }));
  }, []);

  const pushPending = useCallback(async () => {
    let saved = 0;
    const check = sameStudent();
    for (const u of stateRef.current.unsure ?? []) {
      check();
      try {
        await ('course' in u ? pushCourse(u.course) : pushSlot(u.slot, u.courseServerId));
      } catch (e) {
        if (!isRefused(e)) continue; // later
        setState((prev) => ({ ...prev, unsure: prev.unsure?.filter((x) => unsureId(x) !== unsureId(u)) })); // not there
      }
    }
    // What was taken off on the phone, first: Zuri would go on sending reminders for it.
    for (const r of stateRef.current.removals ?? []) {
      check();
      try {
        if (await askFlag('onboarding_v1')) await (r.kind === 'course' ? archiveAcademicCourse(r.serverId) : deleteTimetableSlot(r.serverId));
        saved += 1;
      } catch (e) {
        if (!isRefused(e)) continue; // later
        console.warn('Zuri refused to remove something', e); // already gone, or not ours
      }
      setState((prev) => ({ ...prev, removals: prev.removals?.filter((x) => x.serverId !== r.serverId) }));
    }
    for (const course of stateRef.current.courses.filter((c) => c.pendingSync)) {
      check();
      try {
        if (!course.sent) markSent(course.id);
        await pushCourse(course);
        saved += 1;
      } catch (e) {
        if (e instanceof ApiError && e.kind !== 'server') return; // offline: stop, it goes again by itself
        if (!isRefused(e)) continue; // a fault there with this one: the others go on
        console.warn(`Could not save ${course.code} on the server`, e);
        keepLocal('courses', course.id);
      }
    }
    // Classes go to the academic service, which only knows catalogue courses.
    for (const slot of stateRef.current.timetable.filter((t) => t.pendingSync)) {
      const course = stateRef.current.courses.find((c) => c.id === slot.courseId);
      if (!course?.serverId) continue; // course not saved yet: try again after it is
      if (!course.catalogue && !course.onAcademic) {
        keepLocal('timetable', slot.id);
        continue;
      }
      check();
      try {
        if (!slot.sent) markSent(slot.id);
        await pushSlot(slot, course.serverId);
        saved += 1;
      } catch (e) {
        if (e instanceof ApiError && e.kind !== 'server') break;
        if (!isRefused(e)) continue;
        console.warn(`Could not save a ${slot.courseCode} class on the server`, e);
        keepLocal('timetable', slot.id);
      }
    }
    // Let the student's other devices pick up the new courses and classes.
    if (saved) announceChange('courses');
  }, [pushCourse, pushSlot, keepLocal, markSent]);

  // One push at a time; changes made during a push run straight after it.
  const pushing = useRef(false);
  const pushAgain = useRef(false);
  const schedulePush = useCallback(async () => {
    if (!signedIn()) return;
    if (pushing.current) {
      pushAgain.current = true;
      return;
    }
    pushing.current = true;
    try {
      do {
        pushAgain.current = false;
        await pushPending();
      } while (pushAgain.current);
    } catch (e) {
      if (!(e instanceof ApiError)) throw e; // else someone signed out half-way: nothing of theirs may go on
    } finally {
      pushing.current = false;
    }
  }, [pushPending]);

  const hasPending = state.courses.some((c) => c.pendingSync) || state.timetable.some((t) => t.pendingSync) || !!state.removals?.length || !!state.unsure?.length;
  useEffect(() => {
    if (canSync && hasPending) schedulePush();
  }, [canSync, hasPending, state.courses, state.timetable, state.removals, state.unsure, schedulePush]);

  // ─── Pull: replace sample / stale data with what the server has ───

  const syncing = useRef(false);
  const syncAgain = useRef(false);
  const syncFromServer = useCallback(async (): Promise<void> => {
    if (!isBackendConfigured) return;
    await loadAuth();
    if (!currentUser()) {
      setSync({ status: 'local' });
      return;
    }
    if (syncing.current) {
      // A sync is already running with data fetched earlier: run another one after it.
      syncAgain.current = true;
      return;
    }
    syncing.current = true;
    setSync((s) => ({ ...s, status: 'syncing', error: undefined }));
    try {
      // Phase 1 just switched on: move the student's own courses (saved earlier in the
      // content service, classes kept on the phone) into the academic service, once.
      const check = sameStudent();
      await loadFlags();
      check();
      if (isOn('onboarding_v1')) {
        const prev = stateRef.current;
        const upgrade = new Set(
          prev.courses.filter((c) => c.serverId && !c.catalogue && !c.onAcademic && !c.pendingSync && !c.academicTried).map((c) => c.id)
        );
        if (upgrade.size) {
          const next: StudentAcademicState = {
            ...prev,
            courses: prev.courses.map((c) => (upgrade.has(c.id) ? { ...c, pendingSync: true, academicTried: true } : c)),
            timetable: prev.timetable.map((t) => (upgrade.has(t.courseId) && !t.serverId ? { ...t, pendingSync: true } : t)),
          };
          stateRef.current = next; // schedulePush reads the ref straight away
          setState(next);
        }
      }

      await schedulePush();

      // What Zuri had before it was asked. Something saved there since isn't in its answer, and isn't gone.
      const asked = new Set([...stateRef.current.courses, ...stateRef.current.timetable].map((x) => x.serverId));
      const [enrolled, personal, slots, next, today, stats] = await Promise.allSettled([
        getEnrolledCourses(),
        getPersonalCourses(),
        getTimetable(),
        getNextClass(),
        getTodayTimeline(),
        getStudyStats(),
      ]);
      check();
      const results = [enrolled, personal, slots, next, today, stats];
      const failure = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
      if (failure && results.every((r) => r.status === 'rejected')) throw failure.reason;

      type ServerCourse = Omit<CourseItem, 'id' | 'color'> & { serverId: string; clientId?: string };
      const serverCourses: ServerCourse[] = [];
      const seen = new Set<string>();
      if (enrolled.status === 'fulfilled') {
        for (const c of enrolled.value ?? []) {
          if (c.archived || seen.has(normCode(c.code || c.title))) continue;
          seen.add(normCode(c.code || c.title));
          serverCourses.push({
            serverId: c.id,
            clientId: c.client_id ?? undefined,
            code: c.code || c.title,
            title: c.title,
            units: c.credit_units || 3,
            // Phase 1 private courses come back here too; only "catalogue" ones are the school's.
            catalogue: (c.visibility ?? 'catalogue') === 'catalogue',
            onAcademic: true,
            syllabus: c.syllabus,
            lectures: c.lectures,
            events: c.events,
          });
        }
      }
      if (personal.status === 'fulfilled') {
        for (const c of personal.value) {
          const code = c.code || c.name;
          if (seen.has(normCode(code))) continue;
          seen.add(normCode(code));
          serverCourses.push({
            serverId: c.id,
            code,
            title: c.name,
            units: c.credit_units || 3,
            catalogue: false,
            onAcademic: false,
            lecturer: c.description?.replace(/^Lecturer:\s*/, '') || undefined,
          });
        }
      }
      const serverSlots: AcademicTimetableEntry[] =
        slots.status === 'fulfilled' ? slots.value ?? [] : [];

      setState((prev) => {
        if (!serverCourses.length) return prev; // nothing on the server yet: keep the phone's data
        // Taken off on this phone, before or after the server was asked. Read here, where it's always up to date:
        // one that has just been added back must not be left out.
        const removed = new Set(prev.hiddenServerIds ?? []);
        // Or taken off without knowing it had got there.
        const unsureCourses = (prev.unsure ?? []).flatMap((u) => ('course' in u ? [normCode(u.course.code)] : []));
        const unsureSlots = (prev.unsure ?? []).flatMap((u) => ('slot' in u ? [slotKey(u.courseServerId, u.slot)] : []));

        // Keep each course's id on the phone (lectures, materials… point at it).
        const localByCode = new Map(prev.courses.map((c) => [normCode(c.code), c]));
        const localById = new Map(prev.courses.map((c) => [c.id, c]));
        const merged: CourseItem[] = serverCourses.flatMap(({ clientId, ...s }, i) => {
          const local = (clientId && localById.get(clientId)) || localByCode.get(normCode(s.code));
          if (removed.has(s.serverId) || (!local && unsureCourses.includes(normCode(s.code)))) return [];
          return local
            ? {
                ...local,
                ...s,
                ...(local.editedLocally ? { title: local.title } : {}),
                lecturer: local.editedLocally ? local.lecturer : s.lecturer ?? local.lecturer,
                pendingSync: false,
              }
            : { ...s, id: s.serverId, color: COURSE_COLORS[i % COURSE_COLORS.length] };
        });
        const mergedCodes = new Set(merged.map((c) => normCode(c.code)));
        // Gone from the server means removed elsewhere, but only where the server had it and answered.
        // One it never took (offline, or refused) is still the student's course.
        const stays = (c: CourseItem) =>
          c.pendingSync || !c.serverId || !asked.has(c.serverId) || (c.onAcademic || c.catalogue ? enrolled : personal).status === 'rejected';
        const courses = [...merged, ...prev.courses.filter((c) => stays(c) && !mergedCodes.has(normCode(c.code)))];
        const courseIds = new Set(courses.map((c) => c.id));

        let timetable = prev.timetable.filter((t) => courseIds.has(t.courseId));
        if (slots.status === 'fulfilled') {
          const idByServerId = new Map(courses.filter((c) => c.serverId).map((c) => [c.serverId!, c.id]));
          const serverIdOf = new Map(courses.map((c) => [c.id, c.serverId]));
          const idByCode = new Map(courses.map((c) => [normCode(c.code), c.id]));
          const fromServer: TimetableSlot[] = serverSlots
            .filter((e) => !removed.has(e.id) && !removed.has(e.course_id)) // nor the classes of a course that was taken off
            .filter((e) => e.day_of_week >= 0 && e.day_of_week <= 7) // 0 (or 7) = Sunday
            .map((e) => ({
              id: e.id,
              serverId: e.id,
              courseId: idByServerId.get(e.course_id) ?? idByCode.get(normCode(e.course_code)) ?? e.course_id,
              courseCode: e.course_code,
              day: e.day_of_week === 0 || e.day_of_week === 7 ? 'Sun' : DAYS[e.day_of_week - 1],
              startTime: to12h(e.start_time),
              endTime: to12h(e.end_time),
              venue: cleanVenue(e.venue),
              // Older servers don't store the link: keep the one saved on this phone.
              meetingUrl: e.meeting_url || prev.timetable.find((t) => t.serverId === e.id)?.meetingUrl,
            }));
          // Server classes replace the ones it already has; classes only on this phone stay.
          // One whose answer was lost is there already, under the server's id.
          const there = (t: TimetableSlot) =>
            t.sent && fromServer.some((s) => slotKey(s.courseId, s) === slotKey(t.courseId, t));
          timetable = [...fromServer.filter((s) => !unsureSlots.includes(slotKey(serverIdOf.get(s.courseId) ?? s.courseId, s))), ...timetable.filter((t) => (!t.serverId ? !there(t) : !asked.has(t.serverId) && !fromServer.some((s) => s.serverId === t.serverId)))];
        }
        return { ...prev, courses, timetable };
      });

      if (next.status === 'fulfilled') setNextClass(next.value);
      if (today.status === 'fulfilled') setTodayTimeline(today.value);
      if (stats.status === 'fulfilled') setStudyStats(stats.value);

      const first = serverCourses.find((c) => c.catalogue);
      if (first) {
        getWeakTopics(first.serverId)
          .then(setWeakTopics)
          .catch(() => {}); // the course may not be in the mastery model yet
      }

      const haveCourses = [enrolled, personal, slots].every((r) => r.status === 'fulfilled');
      setSync((s) => ({
        status: failure ? 'error' : 'synced',
        error: failure ? (failure.reason as Error)?.message : undefined,
        lastSyncedAt: haveCourses ? Date.now() : s.lastSyncedAt,
      }));
    } catch (e) {
      const offline = e instanceof ApiError && e.kind === 'network';
      setSync((s) => ({
        ...s,
        status: offline ? 'offline' : 'error',
        error: e instanceof Error ? e.message : 'Could not sync your courses.',
      }));
    } finally {
      syncing.current = false;
      if (syncAgain.current) {
        syncAgain.current = false;
        syncFromServer();
      }
    }
  }, [schedulePush]);

  // Sync once saved data is loaded, and again whenever someone signs in.
  useEffect(() => {
    if (!canSync) return;
    syncFromServer();
    return onAuthChange((user) => {
      if (user) syncFromServer();
      else setSync({ status: 'local' });
    });
  }, [canSync, syncFromServer]);

  // What didn't get through goes again by itself: changes waiting on the phone, or courses never fetched yet.
  const neverFetched = !sync.lastSyncedAt && (sync.status === 'error' || sync.status === 'offline');
  useKeepTrying(canSync, hasPending || neverFetched, () => {
    if (neverFetched) syncFromServer();
    else if (hasPending) schedulePush();
  });

  // Name, university, department, level and semester live on the account too
  // (services/phase3/profile.ts): pulled on start, sign-in and return to the app,
  // pushed after every change (queued while offline).
  useEffect(() => {
    if (!canSync) return;
    return profileSync.attach(
      createProfileAdapter({
        get: (): ProfileDetails => {
          const s = stateRef.current;
          return {
            studentName: s.studentName,
            university: s.university,
            department: s.department,
            level: s.level,
            semester: s.semester,
            matricNumber: s.matricNumber,
          };
        },
        set: (fn) => {
          const s = stateRef.current;
          const next = fn({
            studentName: s.studentName,
            university: s.university,
            department: s.department,
            level: s.level,
            semester: s.semester,
            matricNumber: s.matricNumber,
          });
          stateRef.current = { ...s, ...next };
          setState((prev) => ({ ...prev, ...next }));
        },
      })
    );
  }, [canSync]);

  // Another of the student's devices added courses or classes: re-sync.
  useEffect(() => {
    if (!canSync) return;
    return onRemoteChange('courses', () => {
      syncFromServer();
    });
  }, [canSync, syncFromServer]);

  const actOnTimelineCard = useCallback(async (id: string) => {
    if (!signedIn()) return;
    try {
      await actOnIntervention(id);
      setTodayTimeline((prev) =>
        prev ? { ...prev, cards: prev.cards.map((c) => (c.id === id ? { ...c, is_acted_upon: true } : c)) } : prev
      );
    } catch (e) {
      console.warn('Could not update the timeline card', e);
    }
  }, []);

  const dismissTimelineCard = useCallback(async (id: string) => {
    setTodayTimeline((prev) => (prev ? { ...prev, cards: prev.cards.filter((c) => c.id !== id) } : prev));
    if (!signedIn()) return;
    try {
      await dismissIntervention(id);
    } catch (e) {
      console.warn('Could not dismiss the timeline card', e);
    }
  }, []);

  const submitLearningSignal: AcademicContextType['submitLearningSignal'] = useCallback(async (signal) => {
    if (!signedIn()) return;
    const course = stateRef.current.courses.find((c) => c.id === signal.courseId);
    if (!course?.serverId || !course.catalogue) return; // mastery is tracked for catalogue courses only
    try {
      await recordLearningSignal({
        course_id: course.serverId,
        topic: signal.topic,
        subtopic: signal.subtopic,
        signal_type: signal.signalType,
        score: signal.score,
        max_score: signal.maxScore,
      });
    } catch {
      // best effort
    }
  }, []);

  const setAcademicInfo: AcademicContextType['setAcademicInfo'] = (info) => {
    const prev = stateRef.current;
    const changed = SYNCED_FIELDS.some((k) => k in info && (info as Record<string, unknown>)[k] !== prev[k]);
    // Update the ref now so the queued save sends these values even before the next render.
    stateRef.current = { ...prev, ...info };
    setState((p) => ({
      ...p,
      ...info,
    }));
    if (changed) profileSync.enqueue({ key: PROFILE_KEY });
  };

  const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;

  const addCourse = (course: Omit<CourseItem, 'id'>) => {
    const newCourse: CourseItem = {
      ...course,
      id: uid(),
      color: course.color || '#2c3930',
      pendingSync: true,
    };
    setState((prev) => ({
      ...prev,
      courses: [...prev.courses, newCourse],
    }));
    return newCourse.id;
  };

  const removeCourse = (id: string) => {
    setState((prev) => ({
      ...prev,
      ...forget(prev, prev.courses.filter((c) => c.id === id), prev.timetable.filter((t) => t.courseId === id)),
      courses: prev.courses.filter((c) => c.id !== id),
      timetable: prev.timetable.filter((t) => t.courseId !== id),
    }));
  };

  const addTimetableSlot = (slot: Omit<TimetableSlot, 'id'>) => {
    const newSlot: TimetableSlot = {
      ...slot,
      venue: cleanVenue(slot.venue),
      id: uid(),
      pendingSync: true,
    };
    setState((prev) => ({
      ...prev,
      timetable: [...prev.timetable, newSlot],
    }));
  };

  const removeTimetableSlot = (id: string) => {
    setState((prev) => ({
      ...prev,
      ...forget(prev, [], prev.timetable.filter((t) => t.id === id)),
      timetable: prev.timetable.filter((t) => t.id !== id),
    }));
  };

  const editCourse = (id: string, patch: { title?: string; lecturer?: string }) => {
    setState((prev) => ({
      ...prev,
      courses: prev.courses.map((c) =>
        c.id === id
          ? {
              ...c,
              ...(patch.title?.trim() ? { title: patch.title.trim() } : {}),
              ...(patch.lecturer !== undefined ? { lecturer: patch.lecturer.trim() || undefined } : {}),
              editedLocally: true,
            }
          : c
      ),
    }));
  };

  // The server has no "edit class" call, so an edit replaces the class: the old one is
  // removed (on the server too) and the changed one is saved like a new class.
  const updateTimetableSlot = (id: string, patch: Partial<Omit<TimetableSlot, 'id'>>) => {
    const old = stateRef.current.timetable.find((t) => t.id === id);
    if (!old) return;
    const { id: _id, serverId: _serverId, pendingSync: _pending, ...rest } = old;
    removeTimetableSlot(id);
    addTimetableSlot({ ...rest, ...patch });
  };

  /** Replace the whole timetable (e.g. an import). New slots are saved on the server too. */
  const setTimetableSlots = (slots: TimetableSlot[]) => {
    setState((prev) => {
      const kept = new Set(slots.map((s) => s.serverId).filter(Boolean));
      return {
        ...prev,
        ...forget(prev, [], prev.timetable.filter((t) => !kept.has(t.serverId))),
        timetable: slots.map((s) => ({ ...s, venue: cleanVenue(s.venue) })).map((s) => (s.serverId ? s : { ...s, pendingSync: true })),
      };
    });
  };

  const applyTimetableImport: AcademicContextType['applyTimetableImport'] = (result, replaceExisting) => {
    setState((prev) => {
      const returned = new Set([...result.courses.map((c) => c.id), ...result.slots.map((s) => s.id)]);
      // Courses the student removed earlier and has now imported again come back.
      const hiddenServerIds = (prev.hiddenServerIds ?? []).filter((id) => !returned.has(id));

      const courses = [...prev.courses];
      for (const d of result.courses) {
        const code = d.code || d.title;
        const patch: Partial<CourseItem> = {
          serverId: d.id,
          code,
          title: d.title,
          units: d.credit_units || 3,
          catalogue: (d.visibility ?? 'catalogue') === 'catalogue',
          onAcademic: true,
          pendingSync: false,
          syllabus: d.syllabus ?? undefined,
          lectures: d.lectures,
          events: d.events,
        };
        const i = courses.findIndex(
          (c) => c.serverId === d.id || (!!d.client_id && c.id === d.client_id) || normCode(c.code) === normCode(code)
        );
        if (i >= 0) courses[i] = { ...courses[i], ...patch };
        else courses.push({ ...(patch as Omit<CourseItem, 'id'>), id: d.id, color: COURSE_COLORS[courses.length % COURSE_COLORS.length] });
      }

      const byServerId = new Map(courses.filter((c) => c.serverId).map((c) => [c.serverId!, c]));
      const importedCourseIds = new Set(result.courses.map((d) => byServerId.get(d.id)?.id).filter(Boolean));
      const slotIds = new Set(result.slots.map((s) => s.id));
      let timetable = prev.timetable.filter((t) => !slotIds.has(t.serverId ?? t.id));
      if (replaceExisting) timetable = timetable.filter((t) => !importedCourseIds.has(t.courseId));
      const imported: TimetableSlot[] = result.slots.map((s) => {
        const course = byServerId.get(s.course_id);
        return {
          id: s.id,
          serverId: s.id,
          courseId: course?.id ?? s.course_id,
          courseCode: course?.code ?? '',
          day: s.day_of_week === 0 || s.day_of_week === 7 ? 'Sun' : DAYS[Math.max(0, Math.min(5, s.day_of_week - 1))],
          startTime: to12h(s.start_time),
          endTime: to12h(s.end_time),
          venue: cleanVenue(s.venue),
        };
      });
      return { ...prev, hiddenServerIds, removals: prev.removals?.filter((r) => !returned.has(r.serverId)), courses, timetable: [...timetable, ...imported] };
    });
    announceChange('courses');
    syncFromServer();
  };

  const updatePreferences = (prefs: Partial<StudentPreferences>) => {
    setState((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        ...prefs,
      },
    }));
    // Server-side reminders (push / email) follow the phone's switches.
    if (signedIn() && (prefs.lectureReminders !== undefined || prefs.assignmentAlerts !== undefined)) {
      const merged = { ...stateRef.current.preferences, ...prefs };
      updateNotificationPreferences({
        notify_on_study_reminder: merged.lectureReminders,
        notify_on_goal_completion: merged.assignmentAlerts,
      }).catch((e) => console.warn('Could not save reminder settings on the server', e));
    }
  };

  return (
    <AcademicContext.Provider
      value={{
        state,
        hydrated,
        setAcademicInfo,
        addCourse,
        removeCourse,
        addTimetableSlot,
        removeTimetableSlot,
        setTimetableSlots,
        updateTimetableSlot,
        editCourse,
        applyTimetableImport,
        updatePreferences,
        sync,
        syncFromServer,
        todayTimeline,
        nextClass,
        studyStats,
        weakTopics,
        actOnTimelineCard,
        dismissTimelineCard,
        submitLearningSignal,
      }}
    >
      {children}
    </AcademicContext.Provider>
  );
}

export function useAcademic() {
  const context = useContext(AcademicContext);
  if (!context) {
    throw new Error('useAcademic must be used within an AcademicProvider');
  }
  return context;
}

export const useAcademicContext = useAcademic;
