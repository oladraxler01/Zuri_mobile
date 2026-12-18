import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { TimetableSlot } from '@/context/academic-context';
import type { LectureQuestion, NoteSection } from '@/types/lecture';
import type { AssessmentKind } from '@/types/planner';
import { loadJSON, saveJSON, STORAGE_KEYS } from '@/utils/storage';
import { onReset } from '@/utils/reset';
import { useSession } from '@/context/session-context';
import {
  courseFromDTO,
  createTaughtCourse,
  deleteTaughtCourse,
  getLecturerProfile,
  listTaughtCourses,
  pushTaughtCourse,
  putLecturerProfile,
} from '@/services/lecturer-api';

export interface LecturerProfile {
  title: string; // Dr., Prof., Mr., Mrs., Engr.
  fullName: string;
  staffId: string;
  department: string;
  /** staff ID confirmed by a school admin (from the server) */
  verified: boolean;
  onboarded: boolean;
}

export interface TeachingSlot {
  id: string;
  day: TimetableSlot['day'];
  startTime: string;
  endTime: string;
  venue: string;
}

export interface TaughtCourse {
  id: string;
  code: string;
  title: string;
  level: string;
  cohortSize: number;
  slots: TeachingSlot[];
  /** false: changed on this phone and not yet saved to the server */
  synced?: boolean;
}

export interface Announcement {
  id: string;
  courseId: string;
  title: string;
  body: string;
  createdAt: string;
  important: boolean;
}

export interface LecturerQuiz {
  id: string;
  courseId: string;
  title: string;
  /** where the questions came from, e.g. "Lecture · Intro to DP" */
  source: string;
  questions: LectureQuestion[];
  status: 'draft' | 'published';
  createdAt: string;
}

export interface RevisionPack {
  id: string;
  courseId: string;
  title: string;
  sections: NoteSection[];
  createdAt: string;
  published: boolean;
}

export interface PublishedAssessment {
  id: string;
  courseId: string;
  kind: AssessmentKind;
  title: string;
  dueAt: string;
  venue?: string;
  weight?: number;
  instructions?: string;
  createdAt: string;
}

interface LecturerState {
  profile: LecturerProfile;
  courses: TaughtCourse[];
  announcements: Announcement[];
  quizzes: LecturerQuiz[];
  packs: RevisionPack[];
  assessments: PublishedAssessment[];
  /** courses removed on this phone that the server still has */
  pendingDeletes?: string[];
}

const initial: LecturerState = {
  profile: { title: 'Dr.', fullName: '', staffId: '', department: '', verified: false, onboarded: false },
  courses: [],
  announcements: [],
  quizzes: [],
  packs: [],
  assessments: [],
};

const uid = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

interface LecturerContextType extends LecturerState {
  hydrated: boolean;
  /** true while the teaching list is being saved to or read from the server */
  syncing: boolean;
  updateProfile: (p: Partial<LecturerProfile>) => void;
  setCourses: (courses: TaughtCourse[]) => void;
  addCourse: (c: Omit<TaughtCourse, 'id'>) => string;
  updateCourse: (id: string, patch: Partial<TaughtCourse>) => void;
  removeCourse: (id: string) => void;
  addAnnouncement: (a: Omit<Announcement, 'id' | 'createdAt'>) => void;
  deleteAnnouncement: (id: string) => void;
  saveQuiz: (q: Omit<LecturerQuiz, 'id' | 'createdAt'> & { id?: string }) => string;
  deleteQuiz: (id: string) => void;
  savePack: (p: Omit<RevisionPack, 'id' | 'createdAt'> & { id?: string }) => string;
  deletePack: (id: string) => void;
  addAssessment: (a: Omit<PublishedAssessment, 'id' | 'createdAt'>) => void;
  deleteAssessment: (id: string) => void;
}

const LecturerContext = createContext<LecturerContextType | undefined>(undefined);

/** The two courses older builds seeded as examples; never real, so dropped on load. */
function isOldExample(c: TaughtCourse): boolean {
  return (c.id === 'lc1' && c.code === 'CSC 201' && c.cohortSize === 186) || (c.id === 'lc2' && c.code === 'CSC 301' && c.cohortSize === 154);
}

export function LecturerProvider({ children }: { children: React.ReactNode }) {
  const { user, role } = useSession();
  const [s, setS] = useState<LecturerState>(initial);
  const [hydrated, setHydrated] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [dirty, setDirty] = useState(0);
  const latest = useRef(s);
  latest.current = s;
  const running = useRef(false);

  // "Delete all my data" empties this store.
  useEffect(() => onReset(() => setS(initial)), []);

  useEffect(() => {
    loadJSON<LecturerState>(STORAGE_KEYS.lecturer).then((saved) => {
      if (saved)
        setS({
          ...initial,
          ...saved,
          profile: { ...initial.profile, ...saved.profile },
          courses: (saved.courses ?? []).filter((c) => !isOldExample(c)),
        });
      setHydrated(true);
    });
  }, []);
  useEffect(() => {
    if (hydrated) saveJSON(STORAGE_KEYS.lecturer, s);
  }, [s, hydrated]);

  /** Save local changes to the server, then take the server's list as the truth. */
  const sync = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    setSyncing(true);
    try {
      const local = latest.current;
      for (const ref of local.pendingDeletes ?? []) {
        await deleteTaughtCourse(ref).catch((e) => {
          if (e?.status !== 404) throw e;
        });
        setS((x) => ({ ...x, pendingDeletes: (x.pendingDeletes ?? []).filter((r) => r !== ref) }));
      }
      let server = await listTaughtCourses();
      const failed = new Set<string>();
      for (const c of local.courses.filter((x) => x.synced !== true)) {
        const there = server.find((d) => d.client_id === c.id || d.id === c.id);
        try {
          if (there) await pushTaughtCourse(c, there);
          else await createTaughtCourse(c);
        } catch {
          failed.add(c.id); // e.g. lecturer access still pending: stays on this phone, marked not synced
        }
      }
      server = await listTaughtCourses();
      const fromServer = server.map(courseFromDTO);
      setS((x) => {
        // Keep anything changed on the phone since this sync started, or that failed to save.
        const before = new Map(local.courses.map((c) => [c.id, c]));
        const keepLocal = x.courses.filter((c) => c.synced !== true && (failed.has(c.id) || before.get(c.id) !== c));
        const merged = fromServer
          .filter((f) => !(x.pendingDeletes ?? []).includes(f.id))
          .map((f) => keepLocal.find((k) => k.id === f.id) ?? f);
        const extra = keepLocal.filter((k) => !merged.some((m) => m.id === k.id));
        return { ...x, courses: [...merged, ...extra.map((c) => ({ ...c, synced: false }))] };
      });

      const prof = await getLecturerProfile();
      setS((x) => ({
        ...x,
        profile: {
          ...x.profile,
          title: prof.title || x.profile.title,
          fullName: prof.full_name || x.profile.fullName,
          staffId: prof.staff_id ?? x.profile.staffId,
          department: prof.department || x.profile.department,
          verified: prof.verification === 'verified',
          onboarded: x.profile.onboarded || !!prof.onboarded_at,
        },
      }));
    } catch {
      // Offline or server trouble: the phone's copy stays, unsynced courses are retried next time.
    } finally {
      running.current = false;
      setSyncing(false);
    }
  }, []);

  // Sync when signed in as a lecturer, and shortly after each change.
  const online = hydrated && !!user && role === 'lecturer';
  useEffect(() => {
    if (!online) return;
    const t = setTimeout(sync, dirty ? 800 : 0);
    return () => clearTimeout(t);
  }, [online, dirty, sync]);
  const changed = () => setDirty((n) => n + 1);

  const now = () => new Date().toISOString();
  const value: LecturerContextType = {
    ...s,
    hydrated,
    syncing,
    updateProfile: (p) => {
      setS((x) => ({ ...x, profile: { ...x.profile, ...p } }));
      if (online) putLecturerProfile(p).catch(() => {});
    },
    setCourses: (courses) => {
      setS((x) => {
        const gone = x.courses.filter((c) => c.synced === true && !courses.some((n) => n.id === c.id)).map((c) => c.id);
        return {
          ...x,
          courses: courses.map((c) => ({ ...c, synced: false })),
          pendingDeletes: [...(x.pendingDeletes ?? []), ...gone],
        };
      });
      changed();
    },
    addCourse: (c) => {
      const id = uid('lc');
      setS((x) => ({ ...x, courses: [...x.courses, { ...c, id, synced: false }] }));
      changed();
      return id;
    },
    updateCourse: (id, patch) => {
      setS((x) => ({ ...x, courses: x.courses.map((c) => (c.id === id ? { ...c, ...patch, synced: false } : c)) }));
      changed();
    },
    removeCourse: (id) => {
      setS((x) => {
        const c = x.courses.find((k) => k.id === id);
        return {
          ...x,
          courses: x.courses.filter((k) => k.id !== id),
          pendingDeletes: c?.synced === true ? [...(x.pendingDeletes ?? []), id] : x.pendingDeletes,
        };
      });
      changed();
    },
    addAnnouncement: (a) => setS((x) => ({ ...x, announcements: [{ ...a, id: uid('an'), createdAt: now() }, ...x.announcements] })),
    deleteAnnouncement: (id) => setS((x) => ({ ...x, announcements: x.announcements.filter((a) => a.id !== id) })),
    saveQuiz: (q) => {
      const id = q.id ?? uid('qz');
      setS((x) => {
        const exists = x.quizzes.some((z) => z.id === id);
        const item = { ...q, id, createdAt: exists ? x.quizzes.find((z) => z.id === id)!.createdAt : now() };
        return { ...x, quizzes: exists ? x.quizzes.map((z) => (z.id === id ? item : z)) : [item, ...x.quizzes] };
      });
      return id;
    },
    deleteQuiz: (id) => setS((x) => ({ ...x, quizzes: x.quizzes.filter((z) => z.id !== id) })),
    savePack: (p) => {
      const id = p.id ?? uid('rp');
      setS((x) => {
        const exists = x.packs.some((z) => z.id === id);
        const item = { ...p, id, createdAt: exists ? x.packs.find((z) => z.id === id)!.createdAt : now() };
        return { ...x, packs: exists ? x.packs.map((z) => (z.id === id ? item : z)) : [item, ...x.packs] };
      });
      return id;
    },
    deletePack: (id) => setS((x) => ({ ...x, packs: x.packs.filter((z) => z.id !== id) })),
    addAssessment: (a) => setS((x) => ({ ...x, assessments: [...x.assessments, { ...a, id: uid('pa'), createdAt: now() }] })),
    deleteAssessment: (id) => setS((x) => ({ ...x, assessments: x.assessments.filter((a) => a.id !== id) })),
  };

  return <LecturerContext.Provider value={value}>{children}</LecturerContext.Provider>;
}

export function useLecturer() {
  const ctx = useContext(LecturerContext);
  if (!ctx) throw new Error('useLecturer must be used within a LecturerProvider');
  return ctx;
}
