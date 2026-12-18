import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useSession } from '@/context/session-context';
import {
  adminInstitutionId,
  decideLecturerRequest,
  getHierarchy,
  getLecturerRequests,
  getSchoolCourses,
  getSchoolLecturers,
  reassignCourse,
  verifyLecturer,
  type InstitutionHierarchyDTO,
  type LecturerRequestDTO,
  type SchoolCourseDTO,
  type SchoolLecturerDTO,
} from '@/services/school-api';
import { removeKey, STORAGE_KEYS } from '@/utils/storage';
import { onReset } from '@/utils/reset';

/**
 * School Board data, all from the server: the school's structure, the courses
 * taught there and its lecturers. Nothing is invented; what the server can't
 * provide yet, the screens say is not available.
 */

export type InstitutionStatus = 'loading' | 'ready' | 'no-school' | 'error';

interface InstitutionContextType {
  status: InstitutionStatus;
  error: string;
  institutionId: string | null;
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
  const { user, role } = useSession();
  const [status, setStatus] = useState<InstitutionStatus>('loading');
  const [error, setError] = useState('');
  const [institutionId, setInstitutionId] = useState<string | null>(null);
  const [hierarchy, setHierarchy] = useState<InstitutionHierarchyDTO | null>(null);
  const [courses, setCourses] = useState<SchoolCourseDTO[]>([]);
  const [lecturers, setLecturers] = useState<SchoolLecturerDTO[]>([]);
  const [requests, setRequests] = useState<LecturerRequestDTO[]>([]);

  const clear = useCallback(() => {
    setInstitutionId(null);
    setHierarchy(null);
    setCourses([]);
    setLecturers([]);
    setRequests([]);
  }, []);

  // Older builds kept a made-up school on the phone; drop it.
  useEffect(() => {
    removeKey(STORAGE_KEYS.institution);
  }, []);
  useEffect(() => onReset(clear), [clear]);

  const reload = useCallback(async () => {
    setStatus('loading');
    setError('');
    try {
      const id = await adminInstitutionId();
      if (!id) {
        clear();
        setStatus('no-school');
        return;
      }
      setInstitutionId(id);
      const [h, cs, ls, rq] = await Promise.all([
        getHierarchy(id).catch(() => null),
        getSchoolCourses(id),
        getSchoolLecturers(id),
        getLecturerRequests(id).catch(() => []),
      ]);
      setHierarchy(h);
      setCourses(cs);
      setLecturers(ls);
      setRequests(rq);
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
