import { apiRequest } from '@/services/api-client';
import { listMemberships } from '@/services/membership-api';
import { isSchoolAdminRole } from '@/services/account-role';
import { fetchAccess, schoolAccounts, type Access } from '@/services/access-api';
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
  department_id?: string | null;
}

/**
 * The school this account has a role at, and what the roles allow (null from a
 * server that doesn't have roles yet: then a school admin may do everything it
 * had before). `preferred` picks one when there are several.
 */
export async function mySchool(preferred?: string | null): Promise<{ institutionId: string | null; access: Access | null }> {
  const access = await fetchAccess();
  if (access) {
    const mine = schoolAccounts(access);
    const pick = mine.find((a) => a.institution_id === preferred) ?? mine[0];
    return { institutionId: pick?.institution_id ?? null, access };
  }
  const ms = await listMemberships();
  const admin = ms.find((m) => isSchoolAdminRole(m.role) && (m.status ?? 'active') === 'active');
  return { institutionId: admin?.institution_id ?? null, access: null };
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

export type NoticeAudience = 'students' | 'staff' | 'parents' | 'everyone';

export interface SchoolNoticeDTO {
  id: string;
  institution_id: string;
  audience: NoticeAudience;
  title: string;
  body: string;
  recipients: number;
  /** false: from a dean or head of department, to their own people. */
  whole_school?: boolean;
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
    role_given: 'Gave someone a role',
    role_removed: 'Removed someone’s role',
    faculty_added: `Added a ${words.faculty}`,
    department_added: 'Added a department',
    course_department_set: `Moved a ${words.course} to a department`,
    review_raised: 'Asked for a review',
    review_answered: 'Answered a review',
    review_closed: 'Closed a review',
    class_created: 'Created a class',
    class_updated: 'Changed a class',
    class_deleted: 'Deleted a class',
    class_students_added: 'Added students to a class',
    class_student_removed: 'Took a student out of a class',
    student_logins_created: 'Made student logins',
    student_login_off: 'Switched a student login off',
    student_login_on: 'Switched a student login on',
    student_pin_reset: 'Reset a student’s PIN',
    person_invited: 'Invited someone by email',
    invite_accepted: 'Accepted an invitation',
    invite_cancelled: 'Cancelled an invitation',
    staff_added: 'Added staff from a file',
    scores_saved: 'Entered scores',
    results_published: 'Published results',
    results_unpublished: 'Unpublished results',
    record_settings_changed: 'Changed how results or fees work',
    fee_added: 'Added a fee',
    fee_removed: 'Removed a fee',
    payment_recorded: 'Recorded a payment',
    discount_given: 'Gave a discount',
    payment_voided: 'Cancelled a receipt',
    parent_code_made: 'Made a code for a parent',
    parent_linked: 'A parent linked to a student',
    parent_unlinked: 'Ended a parent link',
  };
  return labels[action] ?? action.replace(/_/g, ' ');
}

// ─── Roles, overview and reviews (backend migration 072) ─────────

export interface SchoolOverviewDTO {
  institution_id: string;
  institution_name: string;
  institution_kind: string;
  whole_school: boolean;
  quiet_after_days: number;
  totals: {
    students: number; lecturers: number; classes: number; courses: number; without_lecturer: number;
    quiet: number; open_reviews: number; waiting_for_approval: number;
  };
  departments: {
    id: string; name: string; faculty_id: string; faculty: string;
    lecturers: number; courses: number; without_lecturer: number; quiet: number; open_reviews: number;
  }[];
  unplaced_courses: number;
}

export interface SchoolPersonDTO {
  id: string;
  user_id: string;
  name: string | null;
  email: string | null;
  role: string;
  label: string;
  title: string | null;
  unit: { type: string; id: string; name: string } | null;
  /** 'zuri': set up by Zuri staff, so it can't be removed here. */
  source: 'zuri' | 'school';
}

export interface AppointableRole {
  role: string;
  label: string;
  unit: 'faculty' | 'department' | null;
}

export interface SchoolReviewDTO {
  id: string;
  title: string;
  detail: string | null;
  status: 'open' | 'answered' | 'closed';
  answer: string | null;
  department: { id: string; name: string } | null;
  course: { id: string; code: string; title: string } | null;
  raised_by: string | null;
  answered_by: string | null;
  created_at: string | null;
  can_answer: boolean;
  can_close: boolean;
}

export const getSchoolOverview = (institutionId: string) => apiRequest<SchoolOverviewDTO>('/academic/school/overview', q(institutionId));

export const getSchoolPeople = (institutionId: string) =>
  apiRequest<{ people: SchoolPersonDTO[]; roles: AppointableRole[] }>('/academic/school/people', q(institutionId));

/** Someone without a Zuri account yet is invited by email: the role is waiting when they sign up. */
export const giveRole = (institutionId: string, r: { email: string; role: string; unit_id?: string; title?: string }) =>
  apiRequest<SchoolPersonDTO | { invited: string }>('/academic/school/people', { method: 'POST', body: { ...r, invite: true, institution_id: institutionId } });

export const removeRole = (id: string) => apiRequest(`/academic/school/people/${enc(id)}`, { method: 'DELETE' });

/** A faculty, or a department when `facultyId` is given. */
export const addUnit = (institutionId: string, name: string, facultyId?: string) =>
  apiRequest('/academic/school/units', { method: 'POST', body: { institution_id: institutionId, name, ...(facultyId ? { faculty_id: facultyId } : {}) } });

export const setCourseDepartment = (courseId: string, departmentId: string | null) =>
  apiRequest(`/academic/school/lecturer-courses/${enc(courseId)}/department`, { method: 'PUT', body: { department_id: departmentId } });

export const getReviews = async (institutionId: string) =>
  (await apiRequest<{ reviews: SchoolReviewDTO[] }>('/academic/school/reviews', q(institutionId))).reviews ?? [];

export const raiseReview = (institutionId: string, r: { title: string; detail?: string; lecturer_course_id?: string; department_id?: string }) =>
  apiRequest<SchoolReviewDTO>('/academic/school/reviews', { method: 'POST', body: { ...r, institution_id: institutionId } });

export const answerReview = (id: string, answer: string) =>
  apiRequest<SchoolReviewDTO>(`/academic/school/reviews/${enc(id)}/answer`, { method: 'POST', body: { answer } });

export const closeReview = (id: string) => apiRequest<SchoolReviewDTO>(`/academic/school/reviews/${enc(id)}/close`, { method: 'POST' });
