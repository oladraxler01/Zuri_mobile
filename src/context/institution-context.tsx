import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useSession } from '@/context/session-context';
import {
  decideLecturerRequest,
  getHierarchy,
  getLecturerRequests,
  getSchoolCourses,
  getSchoolLecturers,
  getSchoolOverview,
  mySchool,
  reassignCourse,
  verifyLecturer,
  type InstitutionHierarchyDTO,
  type LecturerRequestDTO,
  type SchoolCourseDTO,
  type SchoolLecturerDTO,
  type SchoolOverviewDTO,
} from '@/services/school-api';
import { isLockedRole } from '@/services/account-role';
import { permissionsAt, schoolAccounts, type AccessAccount, type SchoolPermission } from '@/services/access-api';
import { loadJSON, removeKey, saveJSON, STORAGE_KEYS } from '@/utils/storage';
import { onReset } from '@/utils/reset';

/**
 * School Board data, all from the server: the school's structure, the courses
 * taught there and its lecturers. Nothing is invented; what the server can't
 * provide yet, the screens say is not available.
 */

/** What a school admin could do before the server had roles (it answers with everything they may do now). */
const BEFORE_ROLES = new Set<SchoolPermission>([
  'students.view', 'staff.view', 'staff.approve', 'courses.view', 'courses.manage', 'report.view', 'notices.view', 'notices.send', 'audit.view', 'moderation',
]);

export type InstitutionStatus = 'loading' | 'ready' | 'no-school' | 'error';

interface InstitutionContextType {
  status: InstitutionStatus;
  error: string;
  institutionId: string | null;
  /** The person's roles at this school (a dean who is also in quality assurance has two). */
  accounts: AccessAccount[];
  /** What those roles allow together. The server checks again. */
  can: (permission: SchoolPermission) => boolean;
  /** Counts for the part of the school these roles cover; null from a server that doesn't have roles yet. */
  overview: SchoolOverviewDTO | null;
  /** Open another school this person helps run. */
  chooseSchool: (institutionId: string) => void;
  hierarchy: InstitutionHierarchyDTO | null;
  courses: SchoolCourseDTO[];
  lecturers: SchoolLecturerDTO[];
  /** people who asked to teach here and are waiting for approval */
  requests: LecturerRequestDTO[];
  /** Approve or decline a lecturer request, then reload. */
  decideRequest: (userId: string, approve: boolean) => Promise<void>;
  reload: () => Promise<void>;
  /** Hand a course to another lecturer at the school. Throws with the server's message on failure. */
  reassign: (courseId: string, lecturerUserId: string) => Promise<void>;
  /** Confirm (or undo) a lecturer's staff ID. */
  setVerified: (userId: string, verified: boolean) => Promise<void>;
}

const InstitutionContext = createContext<InstitutionContextType | undefined>(undefined);

export function InstitutionProvider({ children }: { children: React.ReactNode }) {
  const { user, role: signedInAs } = useSession();
  // Nothing is loaded for a school while its app is closed.
  const role = isLockedRole(signedInAs) ? null : signedInAs;
  const [status, setStatus] = useState<InstitutionStatus>('loading');
  const [error, setError] = useState('');
  const [institutionId, setInstitutionId] = useState<string | null>(null);
  const [hierarchy, setHierarchy] = useState<InstitutionHierarchyDTO | null>(null);
  const [courses, setCourses] = useState<SchoolCourseDTO[]>([]);
  const [lecturers, setLecturers] = useState<SchoolLecturerDTO[]>([]);
  const [requests, setRequests] = useState<LecturerRequestDTO[]>([]);
  const [accounts, setAccounts] = useState<AccessAccount[]>([]);
  const [allowed, setAllowed] = useState<Set<string>>(new Set());
  const [overview, setOverview] = useState<SchoolOverviewDTO | null>(null);
  const picked = useRef<string | null>(null); // the school just chosen, before it's saved

  const clear = useCallback(() => {
    setInstitutionId(null);
    setHierarchy(null);
    setCourses([]);
    setLecturers([]);
    setRequests([]);
    setAccounts([]);
    setAllowed(new Set());
    setOverview(null);
  }, []);

  // Older builds kept a made-up school on the phone under this key; now it's which school was open last.
  useEffect(() => {
    loadJSON<{ schoolId?: string }>(STORAGE_KEYS.institution).then((s) => {
      if (s && !s.schoolId) removeKey(STORAGE_KEYS.institution);
    });
  }, []);
  useEffect(() => onReset(clear), [clear]);

  const reload = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const saved = await loadJSON<{ schoolId?: string }>(STORAGE_KEYS.institution);
      const { institutionId: id, access } = await mySchool(picked.current ?? saved?.schoolId);
      if (!id) {
        clear();
        setStatus('no-school');
        return;
      }
      const may = access ? permissionsAt(access, id) : BEFORE_ROLES;
      setInstitutionId(id);
      setAccounts(schoolAccounts(access, id));
      setAllowed(may);
      const [h, cs, ls, rq, ov] = await Promise.all([
        getHierarchy(id).catch(() => null),
        // A bursar sees neither.
        may.has('courses.view') ? getSchoolCourses(id) : [],
        may.has('staff.view') ? getSchoolLecturers(id) : [],
        may.has('staff.approve') ? getLecturerRequests(id).catch(() => []) : [],
        may.has('overview.view') ? getSchoolOverview(id) : null,
      ]);
      setHierarchy(h);
      setCourses(cs);
      setLecturers(ls);
      setRequests(rq);
      setOverview(ov);
      setStatus('ready');
    } catch (e: any) {
      setError(e?.message || 'Could not load your school.');
      setStatus('error');
    }
  }, [clear]);

  useEffect(() => {
    if (user && role === 'institution') reload();
    else {
      clear();
      setStatus('no-school');
    }
  }, [user, role, reload, clear]);

  const value: InstitutionContextType = {
    status,
    error,
    institutionId,
    accounts,
    can: (permission) => allowed.has(permission),
    overview,
    chooseSchool: (id) => {
      if (id === institutionId) return;
      picked.current = id;
      saveJSON(STORAGE_KEYS.institution, { schoolId: id });
      clear();
      // Already in the school app: load it now. Otherwise opening the app does.
      if (role === 'institution') reload();
    },
    hierarchy,
    courses,
    lecturers,
    requests,
    decideRequest: async (userId, approve) => {
      if (!institutionId) return;
      await decideLecturerRequest(institutionId, userId, approve);
      setRequests((r) => r.filter((x) => x.user_id !== userId));
      if (approve) setLecturers(await getSchoolLecturers(institutionId));
    },
    reload,
    reassign: async (courseId, lecturerUserId) => {
      const updated = await reassignCourse(courseId, lecturerUserId);
      setCourses((cs) => cs.map((c) => (c.id === courseId ? updated : c)));
    },
    setVerified: async (userId, verified) => {
      await verifyLecturer(userId, verified);
      setLecturers((ls) => ls.map((l) => (l.user_id === userId ? { ...l, verification: verified ? 'verified' : 'unverified' } : l)));
    },
  };

  return <InstitutionContext.Provider value={value}>{children}</InstitutionContext.Provider>;
}

export function useInstitution() {
  const ctx = useContext(InstitutionContext);
  if (!ctx) throw new Error('useInstitution must be used within an InstitutionProvider');
  return ctx;
}
