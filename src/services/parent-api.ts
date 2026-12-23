import { apiRequest } from '@/services/api-client';
import type { SchoolNoticeDTO } from '@/services/school-api';

/** Parents and the students they're linked to (backend migration 072). */

const enc = encodeURIComponent;

export interface ChildCard {
  id: string;
  name: string | null;
  institution_id: string;
  institution_name: string | null;
  institution_kind: string;
  class_name: string | null;
  relation: string | null;
  since: string | null;
  /** The school keeps results and fees on Zuri (secondary schools). */
  school_records?: boolean;
}

export interface ChildDetail extends ChildCard {
  courses: { code: string; title: string; teachers: string[] }[];
  due: { title: string; kind: string; course_code: string | null; due_at: string }[];
  week: { days_studied: number; minutes: number };
  notices: SchoolNoticeDTO[];
}

export interface Guardian {
  id: string;
  name: string | null;
  email?: string | null;
  relation: string | null;
  since: string | null;
  can_remove?: boolean;
}

export interface GuardianCode {
  code: string;
  expires_at: string;
}

export const linkChild = (code: string, relation?: string) =>
  apiRequest<ChildCard>('/academic/guardians/link', { method: 'POST', body: { code: code.trim(), ...(relation?.trim() ? { relation: relation.trim() } : {}) } });

export const getChildren = async () => (await apiRequest<{ children: ChildCard[] }>('/academic/guardians/children')).children ?? [];
export const getChild = (id: string) => apiRequest<ChildDetail>(`/academic/guardians/children/${enc(id)}`);
export const unlinkGuardian = (id: string) => apiRequest(`/academic/guardians/links/${enc(id)}`, { method: 'DELETE' });

/** The student's side: who can see them. */
export const getMyGuardians = async () => (await apiRequest<{ guardians: Guardian[] }>('/academic/guardians/mine')).guardians ?? [];

/** A one-time code. With no student: the signed-in student's own. */
export const makeGuardianCode = (student?: { userId: string; institutionId: string }) =>
  apiRequest<GuardianCode>('/academic/guardians/codes', {
    method: 'POST',
    body: student ? { student_user_id: student.userId, institution_id: student.institutionId } : {},
  });

export const getStudentGuardians = async (userId: string, institutionId: string) =>
  (await apiRequest<{ guardians: Guardian[] }>(`/academic/school/students/${enc(userId)}/guardians`, { query: { institution_id: institutionId } })).guardians ?? [];
