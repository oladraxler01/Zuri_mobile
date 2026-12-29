import { apiRequest } from '@/services/api-client';
import type { PersonCard } from '@/services/people-api';
import { loadJSON, removeKey, saveJSON } from '@/utils/storage';

/**
 * Class packs (backend migration 079): a course rep sets up a class once, and classmates
 * get the same courses, timetable and notes from one link.
 */

const BASE = '/academic/class-packs';
const enc = encodeURIComponent;

/** The web app's address: it opens Zuri when it's installed, and a page with the download when it isn't. */
export const classLink = (code: string) => `https://app.zurilearn.com/c/${code}`;

export interface PackCourse {
  id: string;
  code: string | null;
  title: string;
  /** Classes a week. */
  classes: number;
}

export interface ClassPreview {
  code: string;
  name: string;
  school: string;
  department: string;
  level: number;
  courses: PackCourse[];
  files: number;
  members: number;
}

export interface PackFile {
  id: string;
  pack_course_id: string;
  material_id: string;
  title: string;
  mine: boolean;
  created_at: string;
}

export type TaskKey = 'courses' | 'notes' | 'approved' | 'members';

export interface PackHead {
  id: string;
  code: string;
  name: string;
  school: string;
  department: string;
  level: number;
  status: 'pending' | 'approved' | 'declined';
}

export interface ClassPack extends PackHead {
  role: 'student' | 'rep';
  courses: (PackCourse & { files: number; my_course_id: string | null })[];
  files: PackFile[];
  /** Course reps only. */
  members?: number;
  active?: number;
  tasks?: { key: TaskKey; done: boolean; count: number; target: number }[];
}

export interface ReviewPack extends PackHead {
  reps: PersonCard[];
  members: number;
  active: number;
  courses: number;
  files: number;
}

export type ClassMember = PersonCard & { role: 'student' | 'rep'; me: boolean };

/** What a link opens. Works signed out. */
export const previewClass = (code: string) => apiRequest<ClassPreview>(`${BASE}/preview/${enc(code)}`, { auth: false });
export const joinClass = (code: string, skip: string[]) => apiRequest<ClassPack>(`${BASE}/join/${enc(code)}`, { method: 'POST', body: { skip } });
export const myClasses = () => apiRequest<{ packs: ClassPack[]; can_approve: boolean }>(`${BASE}/mine`);
export const startClass = (body: { institution_name: string; department: string; level: number }) => apiRequest<ClassPack>(BASE, { method: 'POST', body });
/** Copy the rep's own courses and timetable to the class. */
export const fillClass = (id: string) => apiRequest<ClassPack>(`${BASE}/${enc(id)}/fill`, { method: 'POST', body: {} });
export const removeClassCourse = (id: string, course: string) => apiRequest<ClassPack>(`${BASE}/${enc(id)}/courses/${enc(course)}`, { method: 'DELETE' });
export const addClassFile = (id: string, body: { pack_course_id: string; material_id: string }) => apiRequest<ClassPack>(`${BASE}/${enc(id)}/files`, { method: 'POST', body });
export const removeClassFile = (id: string, file: string) => apiRequest<ClassPack>(`${BASE}/${enc(id)}/files/${enc(file)}`, { method: 'DELETE' });
export const reportClassFile = (id: string, file: string, reason: string) => apiRequest(`${BASE}/${enc(id)}/files/${enc(file)}/report`, { method: 'POST', body: { reason } });
export const classMembers = async (id: string) => (await apiRequest<{ members: ClassMember[] }>(`${BASE}/${enc(id)}/members`)).members ?? [];
export const setClassRole = (id: string, user: string, role: 'rep' | 'student') => apiRequest(`${BASE}/${enc(id)}/members/${enc(user)}`, { method: 'PUT', body: { role } });
export const leaveClass = (id: string) => apiRequest(`${BASE}/${enc(id)}/leave`, { method: 'POST' });
export const classesToReview = async () => (await apiRequest<{ packs: ReviewPack[] }>(`${BASE}/review`)).packs ?? [];
export const decideClass = (id: string, approve: boolean) => apiRequest<PackHead>(`${BASE}/${enc(id)}/decide`, { method: 'POST', body: { approve } });

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "8 courses, full timetable, 34 notes" */
export function whatsInside(p: { courses: PackCourse[]; files: number }): string {
  return [plural(p.courses.length, 'course'), p.courses.some((c) => c.classes) && 'timetable', p.files && plural(p.files, 'note')].filter(Boolean).join(', ');
}

/** The message a rep sends to the class group. */
export function classMessage(p: ClassPack): string {
  return [
    `${p.name}, our class is on Zuri: ${whatsInside({ courses: p.courses, files: p.files.length })}.`,
    '',
    '1. Tap the link and install Zuri.',
    '2. Tap the same link again, then “Set up my class”.',
    '',
    classLink(p.code),
  ].join('\n');
}

// ─── A link opened before signing in ───────────────────────────────

const KEY = 'zuri.class-link.v1';
const KEEP_MS = 7 * 24 * 60 * 60_000;

export const rememberClassLink = (code: string) => saveJSON(KEY, { code, at: Date.now() });

/** The class to set up now that they're signed in, once. */
export async function takeClassLink(): Promise<string | null> {
  const kept = await loadJSON<{ code: string; at: number }>(KEY).catch(() => null);
  if (!kept?.code) return null;
  removeKey(KEY);
  return Date.now() - kept.at < KEEP_MS ? kept.code : null;
}
