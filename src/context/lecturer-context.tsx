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
  listItems,
  createItem,
  updateItem,
  deleteItem,
  type ItemKind,
} from '@/services/lecturer-api';
import { isLockedRole } from '@/services/account-role';
import { ITEM_KINDS, STATE_KEY, itemBody, itemFromDTO } from '@/services/lecturer-items';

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
  /** false: not yet saved to the server */
  synced?: boolean;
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
  /** false: not yet saved to the server */
  synced?: boolean;
}

export interface RevisionPack {
  id: string;
  courseId: string;
  title: string;
  sections: NoteSection[];
  createdAt: string;
  published: boolean;
  /** false: not yet saved to the server */
  synced?: boolean;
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
  /** false: not yet saved to the server */
  synced?: boolean;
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
  /** announcements, quizzes, packs and assessments removed on this phone that the server still has */
  pendingItemDeletes?: { kind: ItemKind; courseId: string; id: string }[];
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

      // Then everything the lecturer made in those courses.
      const localIdOf = new Map(server.map((d) => [d.id, d.client_id || d.id]));
      for (const kind of ITEM_KINDS) await syncItems(kind, localIdOf);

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

  /** One kind of item: send deletes and unsaved changes, then take the server's list. */
  async function syncItems(kind: ItemKind, localIdOf: Map<string, string>) {
    const key = STATE_KEY[kind];
    const snap = latest.current;
    for (const d of (snap.pendingItemDeletes ?? []).filter((p) => p.kind === kind)) {
      try {
        await deleteItem(kind, d.courseId, d.id);
      } catch (e: any) {
        if (e?.status !== 404) continue;
      }
      setS((x) => ({ ...x, pendingItemDeletes: (x.pendingItemDeletes ?? []).filter((p) => !(p.kind === kind && p.id === d.id)) }));
    }
    let server = await listItems(kind);
    const local = snap[key] as { id: string; courseId: string; synced?: boolean }[];
    const failed = new Set<string>();
    for (const it of local.filter((x) => x.synced !== true)) {
      const there = server.find((d) => d.client_id === it.id || d.id === it.id);
      try {
        const body = itemBody(kind, it as never);
        if (there) await updateItem(kind, it.courseId, there.id, body);
        else await createItem(kind, it.courseId, body);
      } catch {
        failed.add(it.id); // e.g. its course isn't on the server yet: retried next sync
      }
    }
    server = await listItems(kind);
    const fromServer = server
      .map((d) => itemFromDTO(kind, d, localIdOf.get(d.lecturer_course_id) ?? d.lecturer_course_id))
      .filter((x): x is NonNullable<typeof x> => !!x);
    setS((x) => {
      const before = new Map(local.map((c) => [c.id, c]));
      const current = x[key] as { id: string; synced?: boolean }[];
      const keepLocal = current.filter((c) => c.synced !== true && (failed.has(c.id) || before.get(c.id) !== c));
      const gone = new Set((x.pendingItemDeletes ?? []).filter((p) => p.kind === kind).map((p) => p.id));
      const merged = fromServer.filter((f) => !gone.has(f.id)).map((f) => keepLocal.find((k) => k.id === f.id) ?? f);
      const extra = keepLocal.filter((k) => !merged.some((m) => m.id === k.id)).map((k) => ({ ...k, synced: false }));
      return { ...x, [key]: [...extra, ...merged] };
    });
  }

  // Not while the lecturer app is closed: unsaved work stays on the phone.
  // Sync when signed in as a lecturer, and shortly after each change.
  const online = hydrated && !!user && role === 'lecturer' && !isLockedRole(role);
  useEffect(() => {
    if (!online) return;
    const t = setTimeout(sync, dirty ? 800 : 0);
    return () => clearTimeout(t);
  }, [online, dirty, sync]);
  const changed = () => setDirty((n) => n + 1);

  const now = () => new Date().toISOString();
  /** Remove an item here; if the server has it, delete it there on the next sync. */
  const removeItem = (kind: ItemKind, id: string) => {
    setS((x) => {
      const key = STATE_KEY[kind];
      const list = x[key] as { id: string; courseId: string; synced?: boolean }[];
      const it = list.find((k) => k.id === id);
      return {
        ...x,
        [key]: list.filter((k) => k.id !== id),
        pendingItemDeletes: it?.synced === true ? [...(x.pendingItemDeletes ?? []), { kind, courseId: it.courseId, id }] : x.pendingItemDeletes,
      };
    });
    changed();
  };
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
    addAnnouncement: (a) => {
      setS((x) => ({ ...x, announcements: [{ ...a, id: uid('an'), createdAt: now(), synced: false }, ...x.announcements] }));
      changed();
    },
    deleteAnnouncement: (id) => removeItem('announcement', id),
    saveQuiz: (q) => {
      const id = q.id ?? uid('qz');
      setS((x) => {
        const exists = x.quizzes.some((z) => z.id === id);
        const item = { ...q, id, createdAt: exists ? x.quizzes.find((z) => z.id === id)!.createdAt : now(), synced: false };
        return { ...x, quizzes: exists ? x.quizzes.map((z) => (z.id === id ? item : z)) : [item, ...x.quizzes] };
      });
      changed();
      return id;
    },
    deleteQuiz: (id) => removeItem('quiz', id),
    savePack: (p) => {
      const id = p.id ?? uid('rp');
      setS((x) => {
        const exists = x.packs.some((z) => z.id === id);
        const item = { ...p, id, createdAt: exists ? x.packs.find((z) => z.id === id)!.createdAt : now(), synced: false };
        return { ...x, packs: exists ? x.packs.map((z) => (z.id === id ? item : z)) : [item, ...x.packs] };
      });
      changed();
      return id;
    },
    deletePack: (id) => removeItem('revision_pack', id),
    addAssessment: (a) => {
      setS((x) => ({ ...x, assessments: [...x.assessments, { ...a, id: uid('pa'), createdAt: now(), synced: false }] }));
      changed();
    },
    deleteAssessment: (id) => removeItem('assessment', id),
  };

  return <LecturerContext.Provider value={value}>{children}</LecturerContext.Provider>;
}

export function useLecturer() {
  const ctx = useContext(LecturerContext);
  if (!ctx) throw new Error('useLecturer must be used within a LecturerProvider');
  return ctx;
}
