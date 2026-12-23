import { apiRequest } from '@/services/api-client';
import { listMemberships } from '@/services/membership-api';
import { managedSchool } from '@/services/account-role';
import type { LecturerCourseDTO } from '@/services/lecturer-api';
import { capital, type SchoolWords } from '@/utils/school-words';

/**
 * School Board (school admin) data from the academic service:
 *   GET  /academic/institutions/:id/hierarchy            faculties → departments → programmes
 *   GET  /academic/school/lecturers                      active lecturers at the admin's school
 *   GET  /academic/school/lecturer-courses               courses taught there
 *   POST /academic/school/lecturer-courses/:id/reassign  hand a course to another lecturer
 *   POST /academic/admin/lecturers/:user_id/verify       confirm a lecturer's staff ID
 */

const enc = encodeURIComponent;

export interface ProgramDTO {
  id: string;
  name: string;
  code: string;
  degree_type?: string | null;
  duration_years?: number | null;
}

export interface DepartmentDTO {
  id: string;
  faculty_id: string;
  name: string;
  code: string;
  programs: ProgramDTO[];
}

export interface FacultyDTO {
  id: string;
  name: string;
  code: string;
  departments: DepartmentDTO[];
}

export interface InstitutionHierarchyDTO {
  id: string;
  name: string;
  code: string;
  domain?: string | null;
  faculties: FacultyDTO[];
}

export interface SchoolLecturerDTO {
  user_id: string;
  institution_id: string;
  title: string | null;
  full_name: string | null;
  department: string | null;
  verification: 'unverified' | 'pending' | 'verified';
}

export interface SchoolCourseDTO extends LecturerCourseDTO {
  former_staff: boolean;
  lecturer_user_id: string | null;
  lecturer_name: string | null;
  published_items: number;
}

/** The school this account administers (first active admin membership), or null. */
export async function adminInstitutionId(): Promise<string | null> {
  return managedSchool(await listMemberships())?.institution_id ?? null;
}

export function getHierarchy(institutionId: string): Promise<InstitutionHierarchyDTO> {
  return apiRequest<InstitutionHierarchyDTO>(`/academic/institutions/${enc(institutionId)}/hierarchy`);
}

export async function getSchoolLecturers(institutionId: string): Promise<SchoolLecturerDTO[]> {
  const res = await apiRequest<{ lecturers: SchoolLecturerDTO[] }>('/academic/school/lecturers', { query: { institution_id: institutionId } });
  return res.lecturers ?? [];
}

export async function getSchoolCourses(institutionId: string): Promise<SchoolCourseDTO[]> {
  const res = await apiRequest<{ courses: SchoolCourseDTO[] }>('/academic/school/lecturer-courses', { query: { institution_id: institutionId } });
  return res.courses ?? [];
}

export function reassignCourse(courseId: string, lecturerUserId: string): Promise<SchoolCourseDTO> {
  return apiRequest<SchoolCourseDTO>(`/academic/school/lecturer-courses/${enc(courseId)}/reassign`, {
    method: 'POST',
    body: { lecturer_user_id: lecturerUserId },
  });
}

export function verifyLecturer(userId: string, verified = true): Promise<unknown> {
  return apiRequest(`/academic/admin/lecturers/${enc(userId)}/verify`, { method: 'POST', body: { verified } });
}

/** "Dr. Ada Obi", or a fallback when the lecturer hasn't set a name. */
export function lecturerLabel(l: Pick<SchoolLecturerDTO, 'title' | 'full_name'>, words: SchoolWords): string {
  const name = l.full_name?.trim();
  if (!name) return `${capital(words.teacher)} (no name yet)`;
  return l.title ? `${l.title} ${name}` : name;
}

// ─── School Board tools (backend migration 054) ──────────────────

export interface SchoolStudentDTO {
  user_id: string;
  institution_id: string;
  name: string | null;
  email: string | null;
  matric_number: string | null;
  courses: number;
  joined_at: string | null;
}

export interface LecturerRequestDTO {
  user_id: string;
  institution_id: string;
  name: string | null;
  title: string | null;
  department: string | null;
  staff_id: string | null;
  email: string | null;
  requested_at: string | null;
}

export type NoticeAudience = 'students' | 'staff' | 'everyone';

export interface SchoolNoticeDTO {
  id: string;
  institution_id: string;
  audience: NoticeAudience;
  title: string;
  body: string;
  recipients: number;
  created_at: string | null;
}

export interface AuditEntryDTO {
  id: string;
  actor_id: string;
  actor_name: string | null;
  action: string;
  resource_type: string;
  resource_id: string;
  details: Record<string, unknown>;
  at: string | null;
}

const q = (institutionId: string) => ({ query: { institution_id: institutionId } });

export async function getSchoolStudents(institutionId: string): Promise<SchoolStudentDTO[]> {
  return (await apiRequest<{ students: SchoolStudentDTO[] }>('/academic/school/students', q(institutionId))).students ?? [];
}

export async function getLecturerRequests(institutionId: string): Promise<LecturerRequestDTO[]> {
  return (await apiRequest<{ requests: LecturerRequestDTO[] }>('/academic/school/lecturer-requests', q(institutionId))).requests ?? [];
}

export function decideLecturerRequest(institutionId: string, userId: string, approve: boolean): Promise<unknown> {
  return apiRequest(`/academic/school/lecturer-requests/${enc(userId)}/${approve ? 'approve' : 'decline'}`, { method: 'POST', ...q(institutionId) });
}

export async function getSchoolNotices(institutionId: string): Promise<SchoolNoticeDTO[]> {
  return (await apiRequest<{ notices: SchoolNoticeDTO[] }>('/academic/school/notices', q(institutionId))).notices ?? [];
}

export function sendSchoolNotice(institutionId: string, n: { audience: NoticeAudience; title: string; body: string }): Promise<SchoolNoticeDTO> {
  return apiRequest<SchoolNoticeDTO>('/academic/school/notices', { method: 'POST', body: { ...n, institution_id: institutionId } });
}

export async function getSchoolAudit(institutionId: string): Promise<AuditEntryDTO[]> {
  return (await apiRequest<{ entries: AuditEntryDTO[] }>('/academic/school/audit', q(institutionId))).entries ?? [];
}

/** Plain words for an audit action. */
export function auditLabel(action: string, words: SchoolWords): string {
  const labels: Record<string, string> = {
    lecturer_approved: `Approved a ${words.teacher}`,
    lecturer_declined: `Declined a ${words.teacher} request`,
    lecturer_verified: 'Confirmed a staff ID',
    lecturer_unverified: 'Removed a staff ID check',
    course_reassigned: `Handed a ${words.course} to another ${words.teacher}`,
    notice_sent: 'Sent a notice',
  };
  return labels[action] ?? action.replace(/_/g, ' ');
}
