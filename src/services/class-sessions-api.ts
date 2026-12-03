import { apiRequest, ApiError } from '@/services/api-client';
import type { Lecture, LectureAnalysis } from '@/types/lecture';

/**
 * Online class notes (plan: online lectures from 11 Jan 2027). A class captured
 * on Zuri web (tab audio) or by the meeting bot becomes a "class session" on the
 * server, which transcribes it and makes notes. The app shows each one as a
 * lecture under its course. Behind the online_classes_v1 flag.
 *
 *   GET    /academic/class-sessions?date=YYYY-MM-DD → { data: ClassSessionDTO[] }
 *   GET    /academic/class-sessions/{id}            → ClassSessionDTO (with notes)
 *   DELETE /academic/class-sessions/{id}            → 204
 */

export type ClassSessionStatus = 'recording' | 'processing' | 'ready' | 'failed';

export interface ClassSessionDTO {
  id: string;
  course_id?: string | null;
  course_code?: string | null;
  title?: string | null;
  source: 'web_capture' | 'phone' | 'bot';
  started_at: string;
  ended_at?: string | null;
  status: ClassSessionStatus;
  error?: string | null;
  duration_seconds?: number | null;
  transcript?: { start: number; end: number; text: string }[];
  summary?: string | null;
  key_points?: string[];
  todos?: { text: string; due_date?: string | null }[];
  questions?: { question: string; options: string[]; correct_index: number; explanation?: string }[];
  flashcards?: { front: string; back: string }[];
}

const unwrap = <T,>(res: any): T => (res && typeof res === 'object' && 'data' in res && !Array.isArray(res) && res.id === undefined ? res.data : res);

export async function listClassSessions(date: string): Promise<ClassSessionDTO[]> {
  const res = await apiRequest<any>('/academic/class-sessions', { query: { date } });
  const list = Array.isArray(res) ? res : res?.data;
  return Array.isArray(list) ? list : [];
}

export async function getClassSession(id: string): Promise<ClassSessionDTO> {
  return unwrap<ClassSessionDTO>(await apiRequest<any>(`/academic/class-sessions/${encodeURIComponent(id)}`));
}

export async function deleteClassSession(id: string): Promise<void> {
  try {
    await apiRequest(`/academic/class-sessions/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return;
    throw e;
  }
}

/** Local id of the lecture made from a class session. */
export const lectureIdFor = (sessionId: string) => `cls_${sessionId}`;

/**
 * A class session as a Zuri lecture, so it shows under its course, on Home, in
 * search and Ask Zuri like any recorded lecture. Course found by id, then code.
 */
export function lectureFromSession(
  s: ClassSessionDTO,
  courses: { id: string; code: string; title: string; serverId?: string }[]
): Lecture {
  const norm = (c: string) => c.replace(/\s+/g, '').toUpperCase();
  const course =
    courses.find((c) => s.course_id && (c.serverId === s.course_id || c.id === s.course_id)) ??
    courses.find((c) => s.course_code && norm(c.code) === norm(s.course_code));
  const code = course?.code ?? s.course_code ?? 'Online class';
  const keyPoints = s.key_points ?? [];
  const analysis: LectureAnalysis | undefined =
    s.status === 'ready' || s.status === 'failed'
      ? {
          source: 'server',
          title: s.title || `${code} online class`,
          summary: s.summary ?? '',
          transcript: (s.transcript ?? []).map((t) => ({ start: t.start, end: t.end, text: t.text })),
          concepts: keyPoints.map((k, i) => ({ id: `kp${i}`, title: k.length > 70 ? `${k.slice(0, 67)}…` : k, summary: k, icon: 'bulb-outline' })),
          questions: (s.questions ?? []).map((q, i) => ({
            id: `q${i}`,
            question: q.question,
            options: q.options,
            correctIndex: q.correct_index,
            explanation: q.explanation ?? '',
          })),
          flashcards: (s.flashcards ?? []).map((f) => ({ question: f.front, answer: f.back })),
          notes: keyPoints.length ? [{ heading: 'Key points', points: keyPoints }] : [],
          todos: (s.todos ?? []).map((t) => ({ text: t.text, dueDate: t.due_date ?? undefined })),
          notesPending: s.status === 'failed' ? s.error || 'Zuri couldn’t make notes for this class.' : undefined,
        }
      : undefined;
  return {
    id: lectureIdFor(s.id),
    classSessionId: s.id,
    courseId: course?.id,
    courseCode: code,
    courseTitle: course?.title ?? s.title ?? '',
    createdAt: s.ended_at || s.started_at,
    durationSeconds: s.duration_seconds ?? 0,
    status: s.status === 'ready' || s.status === 'failed' ? 'ready' : 'processing',
    progress: s.status === 'ready' ? 1 : undefined,
    analysis,
  };
}
