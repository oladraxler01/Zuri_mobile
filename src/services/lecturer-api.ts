import { apiRequest } from '@/services/api-client';
import type { LecturerProfile, TaughtCourse, TeachingSlot } from '@/context/lecturer-context';

/**
 * The lecturer's teaching list and profile on the server
 * (academic service, /academic/lecturer/*). The phone keeps a copy for
 * offline use; the server is the source of truth.
 *
 * Course and slot refs: the server accepts its own id or the client_id the
 * phone sent, so a course made on this phone keeps its local id everywhere.
 */

const enc = encodeURIComponent;

export interface LecturerSlotDTO {
  id: string;
  client_id: string | null;
  day: string;
  start_time: string; // "HH:MM", 24-hour
  end_time: string;
  venue: string | null;
}

export interface LecturerCourseDTO {
  id: string;
  client_id: string | null;
  course_id: string;
  institution_id: string;
  code: string;
  title: string;
  level: number | null;
  cohort_size: number;
  cohort_size_source: 'set' | 'enrolled';
  enrolled_count: number;
  slots: LecturerSlotDTO[];
  updated_at: string | null;
}

export interface LecturerProfileDTO {
  title: string | null;
  full_name: string | null;
  staff_id: string | null;
  department: string | null;
  verification: 'unverified' | 'pending' | 'verified';
  onboarded_at: string | null;
}

// ─── shapes ──────────────────────────────────────────────────────

/** "09:00 AM" → "09:00"; "14:30" stays. */
export function to24h(time: string): string {
  const m = /^\s*(\d{1,2}):(\d{2})\s*([AaPp][Mm])?\s*$/.exec(time);
  if (!m) return time;
  let h = parseInt(m[1], 10);
  const ap = m[3]?.toUpperCase();
  if (ap === 'PM' && h < 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return `${String(h).padStart(2, '0')}:${m[2]}`;
}

/** "14:00" → "02:00 PM" (the phone's display form). */
export function to12h(time: string): string {
  const m = /^(\d{1,2}):(\d{2})/.exec(time);
  if (!m) return time;
  const h = parseInt(m[1], 10);
  const ap = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${String(h12).padStart(2, '0')}:${m[2]} ${ap}`;
}

/** "300L" → 300; anything else → null. */
export function levelNumber(level: string): number | null {
  const m = /(\d{2,4})/.exec(level ?? '');
  return m ? parseInt(m[1], 10) : null;
}

const DAYS: TeachingSlot['day'][] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function slotFromDTO(s: LecturerSlotDTO): TeachingSlot {
  const day = (DAYS.find((d) => d === s.day) ?? 'Mon') as TeachingSlot['day'];
  return { id: s.client_id || s.id, day, startTime: to12h(s.start_time), endTime: to12h(s.end_time), venue: s.venue ?? '' };
}

export function courseFromDTO(c: LecturerCourseDTO): TaughtCourse {
  return {
    id: c.client_id || c.id,
    code: c.code,
    title: c.title,
    level: c.level ? `${c.level}L` : '',
    cohortSize: c.cohort_size ?? 0,
    slots: (c.slots ?? []).map(slotFromDTO),
    synced: true,
  };
}

function slotBody(s: TeachingSlot) {
  return { client_id: s.id, day: s.day, start_time: to24h(s.startTime), end_time: to24h(s.endTime), venue: s.venue };
}

function courseFields(c: TaughtCourse) {
  return { title: c.title, level: levelNumber(c.level), cohort_size: c.cohortSize > 0 ? c.cohortSize : null };
}

// ─── courses ─────────────────────────────────────────────────────

export async function listTaughtCourses(): Promise<LecturerCourseDTO[]> {
  const out: LecturerCourseDTO[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const res = await apiRequest<{ courses: LecturerCourseDTO[]; next_cursor: string | null }>('/academic/lecturer/courses', {
      query: { cursor, limit: '100' },
    });
    out.push(...(res.courses ?? []));
    if (!res.next_cursor) break;
    cursor = res.next_cursor;
  }
  return out;
}

export function createTaughtCourse(c: TaughtCourse): Promise<LecturerCourseDTO> {
  return apiRequest<LecturerCourseDTO>('/academic/lecturer/courses', {
    method: 'POST',
    body: { client_id: c.id, code: c.code, ...courseFields(c), slots: c.slots.map(slotBody) },
  });
}

export function deleteTaughtCourse(ref: string): Promise<unknown> {
  return apiRequest(`/academic/lecturer/courses/${enc(ref)}`, { method: 'DELETE' });
}

/** Bring the server's copy of a course in line with the phone's: fields, then slots. */
export async function pushTaughtCourse(local: TaughtCourse, server: LecturerCourseDTO): Promise<void> {
  const ref = enc(server.id);
  const want = courseFields(local);
  if (want.title !== server.title || want.level !== server.level || (want.cohort_size ?? server.enrolled_count) !== server.cohort_size) {
    await apiRequest(`/academic/lecturer/courses/${ref}`, { method: 'PATCH', body: want });
  }
  const theirs = new Map(server.slots.map((s) => [s.client_id || s.id, s]));
  const mine = new Set(local.slots.map((s) => s.id));
  for (const [key, s] of theirs) {
    if (!mine.has(key)) await apiRequest(`/academic/lecturer/courses/${ref}/slots/${enc(s.id)}`, { method: 'DELETE' });
  }
  for (const s of local.slots) {
    const there = theirs.get(s.id);
    const body = slotBody(s);
    if (!there) {
      await apiRequest(`/academic/lecturer/courses/${ref}/slots`, { method: 'POST', body });
    } else if (there.day !== body.day || there.start_time !== body.start_time || there.end_time !== body.end_time || (there.venue ?? '') !== body.venue) {
      const { client_id: _unused, ...patch } = body;
      await apiRequest(`/academic/lecturer/courses/${ref}/slots/${enc(there.id)}`, { method: 'PATCH', body: patch });
    }
  }
}

// ─── profile ─────────────────────────────────────────────────────

export function getLecturerProfile(): Promise<LecturerProfileDTO> {
  return apiRequest<LecturerProfileDTO>('/academic/lecturer/profile');
}

export function putLecturerProfile(p: Partial<LecturerProfile>): Promise<LecturerProfileDTO> {
  const body: Record<string, unknown> = {};
  if (p.title !== undefined) body.title = p.title;
  if (p.fullName !== undefined) body.full_name = p.fullName;
  if (p.staffId !== undefined) body.staff_id = p.staffId;
  if (p.department !== undefined) body.department = p.department;
  if (p.onboarded) body.onboarded_at = new Date().toISOString();
  return apiRequest<LecturerProfileDTO>('/academic/lecturer/profile', { method: 'PUT', body });
}

// ─── items: announcements, quizzes, revision packs, assessments ──

export type ItemKind = 'announcement' | 'quiz' | 'revision_pack' | 'assessment';

/** URL segment per kind (/academic/lecturer/courses/:id/<segment>). */
export const ITEM_PATH: Record<ItemKind, string> = {
  announcement: 'announcements',
  quiz: 'quizzes',
  revision_pack: 'revision-packs',
  assessment: 'assessments',
};

export interface LecturerItemDTO {
  id: string;
  client_id: string | null;
  kind: ItemKind;
  lecturer_course_id: string;
  title: string;
  status: 'draft' | 'published';
  published: boolean;
  created_at: string | null;
  updated_at: string | null;
  // announcement
  body?: string | null;
  important?: boolean;
  // quiz
  source?: string | null;
  questions?: { id: string; prompt: string; options: string[]; answer_index: number; explanation?: string }[];
  // revision pack
  sections?: { heading: string; points: string[] }[];
  // assessment
  assessment_kind?: string | null;
  due_at?: string | null;
  venue?: string | null;
  weight?: number | null;
  instructions?: string | null;
}

export async function listItems(kind: ItemKind): Promise<LecturerItemDTO[]> {
  const out: LecturerItemDTO[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < 20; page++) {
    const res = await apiRequest<{ items: LecturerItemDTO[]; next_cursor: string | null }>(`/academic/lecturer/${ITEM_PATH[kind]}`, {
      query: { cursor, limit: '100' },
    });
    out.push(...(res.items ?? []));
    if (!res.next_cursor) break;
    cursor = res.next_cursor;
  }
  return out;
}

export function createItem(kind: ItemKind, courseRef: string, body: Record<string, unknown>): Promise<LecturerItemDTO> {
  return apiRequest<LecturerItemDTO>(`/academic/lecturer/courses/${enc(courseRef)}/${ITEM_PATH[kind]}`, { method: 'POST', body });
}

export function updateItem(kind: ItemKind, courseRef: string, ref: string, body: Record<string, unknown>): Promise<LecturerItemDTO> {
  const { client_id: _unused, ...patch } = body;
  return apiRequest<LecturerItemDTO>(`/academic/lecturer/courses/${enc(courseRef)}/${ITEM_PATH[kind]}/${enc(ref)}`, { method: 'PATCH', body: patch });
}

export function deleteItem(kind: ItemKind, courseRef: string, ref: string): Promise<unknown> {
  return apiRequest(`/academic/lecturer/courses/${enc(courseRef)}/${ITEM_PATH[kind]}/${enc(ref)}`, { method: 'DELETE' });
}
