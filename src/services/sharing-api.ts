import { ApiError, apiRequest } from '@/services/api-client';
import { API_BASE } from '@/services/api-config';
import { loadJSON, saveJSON } from '@/utils/storage';
import { onReset } from '@/utils/reset';
import type { PersonCard } from '@/services/people-api';
import type { Flashcard, LectureQuestion, NoteSection, TranscriptSegment } from '@/types/lecture';

/**
 * Sharing with a course group or a contact (backend course groups part 3, migration 057).
 *
 *   POST   /academic/shared                 { course_id | contact_id, kind, ref_type, ref_id?, payload?, title, note?, consent? }
 *   GET    /academic/shared/:id             the item and its content
 *   DELETE /academic/shared/:id             POST /academic/shared/:id/report { reason } | /hide
 *   GET    /academic/groups/:id/feed        POST|DELETE /academic/groups/:id/mute
 *   GET    /academic/groups/:id/reports     POST /academic/reports/:id/resolve { action }
 *   GET    /academic/library
 *
 * Shares made offline wait in a queue on the phone (shown as "Not synced yet")
 * and are sent when the connection is back. The server is the source of truth.
 */

const enc = encodeURIComponent;

export type ShareKind = 'recording' | 'transcript' | 'notes' | 'flashcards' | 'quiz' | 'file';
export type RefType = 'lecture' | 'recording' | 'material' | 'inline';

export const KIND_LABEL: Record<ShareKind, string> = {
  recording: 'Recording',
  transcript: 'Transcript',
  notes: 'Notes',
  flashcards: 'Flashcards',
  quiz: 'Quiz',
  file: 'File',
};

export const KIND_ICON: Record<ShareKind, string> = {
  recording: 'mic-outline',
  transcript: 'document-text-outline',
  notes: 'reader-outline',
  flashcards: 'layers-outline',
  quiz: 'help-circle-outline',
  file: 'document-attach-outline',
};

/** Inline payloads the phone sends and reads. */
export type NotesPayload = { sections: NoteSection[] };
export type FlashcardsPayload = { cards: Flashcard[] };
export type QuizPayload = { questions: Omit<LectureQuestion, 'id'>[] };
export type TranscriptPayload = { segments: Pick<TranscriptSegment, 'start' | 'text'>[] };

export interface ShareBody {
  course_id?: string;
  contact_id?: string;
  kind: ShareKind;
  ref_type: RefType;
  ref_id?: string;
  payload?: NotesPayload | FlashcardsPayload | QuizPayload | TranscriptPayload;
  title: string;
  note?: string;
  consent?: boolean;
}

export interface SharedItemDTO {
  id: string;
  kind: ShareKind;
  ref_type: RefType;
  ref_id: string | null;
  title: string;
  note: string | null;
  official: boolean;
  consent: boolean;
  course: { id: string; code: string; title: string } | null;
  to_contact: boolean;
  from: PersonCard;
  mine: boolean;
  can_remove: boolean;
  created_at: string;
  /** Set on items still waiting in the phone's queue. */
  pending?: boolean;
}

export interface AudioChunk {
  seq: number;
  url: string;
  direct: boolean;
}

export interface SharedContentDTO extends SharedItemDTO {
  payload?: unknown;
  material_id?: string;
  lecture?: {
    title?: string;
    summary?: string | null;
    segments?: { start_ms: number; text: string }[] | null;
    notes?: unknown;
    audio: { available: boolean; chunks: AudioChunk[] };
  } | null;
}

export interface Page<T> {
  items: T[];
  next_before: string | null;
}

/** Inline content is capped by the server at about 200 KB. */
export const MAX_INLINE_BYTES = 190_000;

/** Measured the way the server does: it spaces out its JSON, and writes ’ or é as six characters. */
export function payloadTooLarge(p: unknown): boolean {
  const json = JSON.stringify(p ?? null);
  let size = json.length;
  for (let i = 0; i < json.length && size <= MAX_INLINE_BYTES; i++) {
    const c = json.charCodeAt(i);
    if (c > 126) size += 5;
    else if (c === 44 || c === 58) size += 1; // , and :
  }
  return size > MAX_INLINE_BYTES;
}

/** A long transcript has thousands of short lines, each with its own time. Joined into paragraphs it takes far less room. */
export function joinedSegments(segments: TranscriptPayload['segments']): TranscriptPayload['segments'] {
  const out: TranscriptPayload['segments'] = [];
  for (const s of segments) {
    const last = out[out.length - 1];
    if (last && last.text.length + s.text.length < 500) last.text += ` ${s.text}`;
    else out.push({ start: Math.round(s.start), text: s.text });
  }
  return out;
}

export function shareNow(body: ShareBody): Promise<SharedItemDTO> {
  return apiRequest<SharedItemDTO>('/academic/shared', { method: 'POST', body });
}

export async function getFeed(courseId: string, before?: string): Promise<Page<SharedItemDTO> & { muted: boolean }> {
  return apiRequest(`/academic/groups/${enc(courseId)}/feed`, { query: before ? { before } : undefined });
}

export function getLibrary(before?: string): Promise<Page<SharedItemDTO>> {
  return apiRequest('/academic/library', { query: before ? { before } : undefined });
}

export function getShared(id: string): Promise<SharedContentDTO> {
  return apiRequest<SharedContentDTO>(`/academic/shared/${enc(id)}`);
}

export function removeShared(id: string): Promise<unknown> {
  return apiRequest(`/academic/shared/${enc(id)}`, { method: 'DELETE' });
}

export function hideShared(id: string): Promise<unknown> {
  return apiRequest(`/academic/shared/${enc(id)}/hide`, { method: 'POST' });
}

export function reportShared(id: string, reason: string): Promise<unknown> {
  return apiRequest(`/academic/shared/${enc(id)}/report`, { method: 'POST', body: { reason } });
}

export function setMuted(courseId: string, muted: boolean): Promise<unknown> {
  return apiRequest(`/academic/groups/${enc(courseId)}/mute`, { method: muted ? 'POST' : 'DELETE' });
}

export interface ReportDTO {
  id: string;
  reason: string;
  status: string;
  created_at: string;
  item: SharedItemDTO | null;
}

export async function getCourseReports(courseId: string): Promise<ReportDTO[]> {
  return (await apiRequest<{ reports: ReportDTO[] }>(`/academic/groups/${enc(courseId)}/reports`)).reports ?? [];
}

export function resolveReport(id: string, action: 'remove' | 'dismiss'): Promise<unknown> {
  return apiRequest(`/academic/reports/${enc(id)}/resolve`, { method: 'POST', body: { action } });
}

/** A short-lived link to download a shared file. */
export async function sharedFileUrl(materialId: string): Promise<string> {
  const r = await apiRequest<{ data?: { url: string }; url?: string }>(`/materials/${enc(materialId)}/presign`, {
    method: 'POST',
    body: { action: 'download' },
  });
  const url = r.data?.url ?? r.url;
  if (!url) throw new Error('Couldn’t get a download link.');
  return url;
}

/** Audio chunk URL the player can open (API paths need the base URL). */
export function chunkUri(c: AudioChunk): string {
  return c.direct || /^https?:/.test(c.url) ? c.url : `${API_BASE.replace(/\/api\/v1\/?$/, '')}${c.url}`;
}

// ─── offline queue ─────────────────────────────────────────────────────

export const QUEUE_KEY = 'zuri.sharing.queue.v1';

export interface QueuedShare {
  localId: string;
  body: ShareBody;
  createdAt: string;
  error?: string;
}

let queue: QueuedShare[] | null = null;
// Another account on this phone must never send what this one left waiting.
onReset(() => setQueue([]));
const listeners = new Set<(q: QueuedShare[]) => void>();

async function getQueue(): Promise<QueuedShare[]> {
  if (queue === null) queue = (await loadJSON<QueuedShare[]>(QUEUE_KEY)) ?? [];
  return queue;
}

function setQueue(next: QueuedShare[]) {
  queue = next;
  saveJSON(QUEUE_KEY, next);
  listeners.forEach((fn) => fn(next));
}

export function onQueueChange(fn: (q: QueuedShare[]) => void): () => void {
  listeners.add(fn);
  getQueue().then(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** A queued share shown in a feed or library until it's sent. */
export function queuedAsItem(q: QueuedShare, me: PersonCard): SharedItemDTO {
  return {
    id: q.localId,
    kind: q.body.kind,
    ref_type: q.body.ref_type,
    ref_id: q.body.ref_id ?? null,
    title: q.body.title,
    note: q.body.note ?? null,
    official: false,
    consent: !!q.body.consent,
    course: null,
    to_contact: !!q.body.contact_id,
    from: me,
    mine: true,
    can_remove: true,
    created_at: q.createdAt,
    pending: true,
  };
}

/** Worth trying again later: no connection, maintenance, or a server-side failure (not a refusal like 403/422). */
export function retryable(e: unknown): boolean {
  if (!(e instanceof ApiError)) return true;
  if (e.kind === 'network' || e.kind === 'maintenance') return true;
  return e.kind === 'server' && (e.status === undefined || e.status >= 500 || e.status === 429);
}

/**
 * Share now when online; otherwise (or on a network failure) keep it in the queue.
 * Returns the server item, or null when it was queued.
 */
export async function share(body: ShareBody, online: boolean): Promise<SharedItemDTO | null> {
  if (online) {
    try {
      return await shareNow(body);
    } catch (e) {
      if (!retryable(e)) throw e;
    }
  }
  const q = await getQueue();
  setQueue([...q, { localId: `local_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, body, createdAt: new Date().toISOString() }]);
  return null;
}

export async function dropQueued(localId: string): Promise<void> {
  setQueue((await getQueue()).filter((q) => q.localId !== localId));
}

let flushing = false;

/** Send everything waiting. Items the server refuses keep their error so the person can see why. */
export async function flushQueue(): Promise<number> {
  if (flushing) return 0;
  flushing = true;
  let sent = 0;
  try {
    for (const item of [...(await getQueue())]) {
      try {
        await shareNow(item.body);
        sent += 1;
        setQueue((await getQueue()).filter((q) => q.localId !== item.localId));
      } catch (e) {
        if (retryable(e)) break;
        setQueue((await getQueue()).map((q) => (q.localId === item.localId ? { ...q, error: e instanceof Error ? e.message : 'Refused' } : q)));
      }
    }
  } finally {
    flushing = false;
  }
  return sent;
}
