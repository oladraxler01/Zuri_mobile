import { apiRequest } from '@/services/api-client';
import { listMemberships } from '@/services/membership-api';
import { isSchoolAdminRole } from '@/services/account-role';
import type { LecturerCourseDTO } from '@/services/lecturer-api';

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
  const ms = await listMemberships();
  const admin = ms.find((m) => isSchoolAdminRole(m.role) && (m.status ?? 'active') === 'active');
  return admin?.institution_id ?? null;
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
export function lecturerLabel(l: Pick<SchoolLecturerDTO, 'title' | 'full_name'>): string {
  const name = l.full_name?.trim();
  if (!name) return 'Lecturer (no name yet)';
  return l.title ? `${l.title} ${name}` : name;
}
