import { apiRequest } from '@/services/api-client';
import type { PersonCard } from '@/services/people-api';
import { loadJSON, removeKey, saveJSON } from '@/utils/storage';

/**
 * Bubbles (class packs on the server, migrations 079 and 081): any student puts courses, class
 * times and files behind one link. It works straight away; new things reach everyone in it.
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
  /** The name of whoever made it. */
  owner: string;
  school: string;
  department: string;
  level: number | null;
  courses: PackCourse[];
  files: number;
  members: number;
}

/** What a link opens for someone signed in. */
export interface OpenedLink extends ClassPreview {
  id: string;
  owner_id: string;
  joined: boolean;
}

export interface PackFile {
  id: string;
  /** Null: a file that belongs to no course. */
  pack_course_id: string | null;
  material_id: string;
  title: string;
  mine: boolean;
  created_at: string;
}

export interface PackHead {
  id: string;
  code: string;
  name: string;
  school: string;
  department: string;
  level: number | null;
  /** paused: reported, until Zuri decides. declined: closed by Zuri. */
  status: 'approved' | 'paused' | 'declined';
  link_off: boolean;
}

export interface ClassPack extends PackHead {
  role: 'student' | 'rep';
  owner: string;
  owner_id: string | null;
  is_owner: boolean;
  courses: (PackCourse & { files: number; my_course_id: string | null })[];
  files: PackFile[];
  /** Course reps only. */
  members?: number;
  active?: number;
}

export interface ReviewPack extends PackHead {
  reps: PersonCard[];
  members: number;
  active: number;
  courses: number;
  files: number;
  reports: { reason: string; file: string | null; created_at: string }[];
}

export type ClassMember = PersonCard & { role: 'student' | 'rep'; me: boolean };

/** What a link opens. Works signed out. */
export const previewClass = (code: string) => apiRequest<ClassPreview>(`${BASE}/preview/${enc(code)}`, { auth: false });
export const openLink = (code: string) => apiRequest<OpenedLink>(`${BASE}/link/${enc(code)}`);
export const joinClass = (code: string, skip: string[]) => apiRequest<ClassPack>(`${BASE}/join/${enc(code)}`, { method: 'POST', body: { skip } });
export const myClasses = () => apiRequest<{ packs: ClassPack[]; can_approve: boolean }>(`${BASE}/mine`);
export interface NewBubble {
  name: string;
  institution_name?: string;
  department?: string;
  level?: number;
}
/** The same name again within ten minutes gives the same bubble, so trying again is safe. */
export const newBubble = (body: NewBubble) => apiRequest<ClassPack>(BASE, { method: 'POST', body });
export const changeBubble = (id: string, body: { name?: string; link_off?: boolean }) => apiRequest<ClassPack>(`${BASE}/${enc(id)}`, { method: 'PUT', body });
export const deleteBubble = (id: string) => apiRequest(`${BASE}/${enc(id)}`, { method: 'DELETE' });
/** Copy these of the student's own courses in, with their class times. Again: their latest times. */
export const addMyCourses = (id: string, serverIds: string[]) => apiRequest<ClassPack>(`${BASE}/${enc(id)}/fill`, { method: 'POST', body: { course_ids: serverIds } });
/** A course that isn't one of theirs. */
export const addTypedCourse = (id: string, body: { code: string; title: string }) => apiRequest<ClassPack>(`${BASE}/${enc(id)}/courses`, { method: 'POST', body });
export const reportBubble = (code: string, reason: string) => apiRequest(`${BASE}/report/${enc(code)}`, { method: 'POST', body: { reason } });
export const removeClassCourse = (id: string, course: string) => apiRequest<ClassPack>(`${BASE}/${enc(id)}/courses/${enc(course)}`, { method: 'DELETE' });
/** The same file again changes nothing. Screens showing the bubble catch up by themselves. */
export const addClassFile = async (id: string, body: { pack_course_id?: string; material_id: string; title?: string }) => {
  const pack = await apiRequest<ClassPack>(`${BASE}/${enc(id)}/files`, { method: 'POST', body });
  listeners.forEach((fn) => fn(pack));
  return pack;
};
const listeners = new Set<(p: ClassPack) => void>();
export function onBubbleChanged(fn: (p: ClassPack) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export const removeClassFile = (id: string, file: string) => apiRequest<ClassPack>(`${BASE}/${enc(id)}/files/${enc(file)}`, { method: 'DELETE' });
export const reportClassFile = (id: string, file: string, reason: string) => apiRequest(`${BASE}/${enc(id)}/files/${enc(file)}/report`, { method: 'POST', body: { reason } });
export const classMembers = async (id: string) => (await apiRequest<{ members: ClassMember[] }>(`${BASE}/${enc(id)}/members`)).members ?? [];
export const setClassRole = (id: string, user: string, role: 'rep' | 'student') => apiRequest(`${BASE}/${enc(id)}/members/${enc(user)}`, { method: 'PUT', body: { role } });
export const leaveClass = (id: string) => apiRequest(`${BASE}/${enc(id)}/leave`, { method: 'POST' });
export const classesToReview = async () => (await apiRequest<{ packs: ReviewPack[] }>(`${BASE}/review`)).packs ?? [];
export const decideClass = (id: string, approve: boolean) => apiRequest<PackHead>(`${BASE}/${enc(id)}/decide`, { method: 'POST', body: { approve } });

/** The server refuses these too; said before anything is uploaded. */
export const PAST_PAPERS = 'Past questions can’t go in a bubble. Zuri keeps them in its question bank.';
export const isPastPaper = (title: string) => /\bpast[\s_-]*(exam\w*[\s_-]*)?(questions?|papers?)\b|\bexam(ination)?[\s_-]*(questions?|papers?)\b|\bpqs?\b/i.test(title);

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** "8 courses, timetable, 34 files". Empty when there is nothing in it yet. */
export function whatsInside(p: { courses: Pick<PackCourse, 'classes'>[]; files: number }): string {
  return [p.courses.length && plural(p.courses.length, 'course'), p.courses.some((c) => c.classes) && 'timetable', p.files && plural(p.files, 'file')].filter(Boolean).join(', ');
}

export const EMPTY_BUBBLE = 'Nothing here yet. Add this bubble, and your phone tells you when something comes.';

/** The message that goes to the class group. */
export function bubbleMessage(p: Pick<ClassPack, 'name' | 'code' | 'courses' | 'files'>): string {
  const inside = whatsInside({ courses: p.courses, files: p.files.length });
  return [
    inside ? `${p.name} is on Zuri: ${inside}.` : `${p.name} is on Zuri. Add it now, and your phone tells you when notes come.`,
    '',
    '1. Tap the link and install Zuri.',
    '2. Tap the same link again, then “Add this bubble”.',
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
