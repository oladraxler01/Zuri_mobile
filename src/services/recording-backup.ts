import { Platform } from 'react-native';
import { File, FileMode, Paths, UploadType } from 'expo-file-system';
import { APP_HEADERS, ApiError, apiRequest, requireAccessToken } from '@/services/api-client';
import { deleteServerMaterial } from '@/services/upload-api';
import { chunkUri } from '@/services/sharing-api';
import { loadJSON, saveJSON } from '@/utils/storage';
import { cutWav, parseWav, wavHeader } from '@/utils/wav';
import type { Lecture } from '@/types/lecture';

/**
 * Keeps a copy of each lecture recording on Zuri (backend migration 058).
 *
 *   POST   /academic/recordings                          { client_id, title, parts: [{ bytes, mime_type, … }] }
 *   POST   /academic/recordings/:id/parts/:seq/upload-url  → a short-lived link to PUT the file to
 *   POST   /academic/recordings/:id/parts/:seq/complete    the server checks the file arrived whole
 *   DELETE /academic/recordings/:id                      (:id may be the phone's own lecture id)
 *
 * Every step can be repeated. The server remembers which pieces it has, so after
 * a lost connection or an app restart only the missing ones are sent. Nothing here
 * deletes the phone's copy.
 */

const enc = encodeURIComponent;
const BASE = '/academic/recordings';
/** Long uncompressed recordings go up in pieces of this length (about 19 MB each). */
export const PIECE_SECONDS = 600;
const COPY_BYTES = 1024 * 1024;
const UPLOAD_TIMEOUT_MS = 50 * 60_000;
const MAX_MS = 12 * 3600 * 1000;

const MIME: Record<string, string> = { '.m4a': 'audio/mp4', '.mp4': 'audio/mp4', '.aac': 'audio/aac', '.wav': 'audio/wav', '.webm': 'audio/webm' };

interface ServerPart {
  seq: number;
  bytes: number;
  uploaded: boolean;
}

interface RecordingDTO {
  id: string;
  status: 'uploading' | 'ready';
  audio_deleted_at: string | null;
  retention_until: string | null;
  parts: ServerPart[];
}

export interface PlannedPart {
  uri: string;
  mime: string;
  bytes: number;
  startMs: number;
  durationMs: number;
  /** Set when this is a piece cut out of a longer WAV. */
  piece?: { offset: number; audioBytes: number; fmt: Uint8Array };
}

/** The recording can't be uploaded as it is; trying again by itself won't help. */
export class BackupRefused extends Error {}

/** The audio of a lecture still on this phone, in order, with the lecture second each file starts at. */
function localAudio(lecture: Lecture): { file: File; start: number }[] {
  const uris = [lecture.audioUri, ...(lecture.extraAudioUris ?? [])];
  const starts = lecture.audioPartStarts ?? [];
  return uris.flatMap((uri, i) => {
    if (!uri) return [];
    const file = new File(uri);
    return file.exists && file.size > 0 ? [{ file, start: starts[i] ?? 0 }] : [];
  });
}

export async function planParts(lecture: Lecture): Promise<PlannedPart[]> {
  const files = localAudio(lecture);
  const out: PlannedPart[] = [];
  for (const { file, start } of files) {
    const startMs = Math.round(start * 1000);
    const mime = MIME[file.extension.toLowerCase()];
    if (!mime) throw new BackupRefused('This recording’s file type can’t be saved to Zuri.');
    if (mime === 'audio/wav') {
      const handle = file.open(FileMode.ReadOnly);
      let info;
      try {
        info = parseWav(await handle.readBytes(8192), file.size);
      } finally {
        handle.close();
      }
      if (info) {
        const pieces = cutWav(info, PIECE_SECONDS);
        const fmt = info.fmt;
        if (pieces.length > 1) {
          const header = wavHeader(fmt, 0).length;
          pieces.forEach((p) =>
            out.push({
              uri: file.uri,
              mime,
              bytes: header + p.audioBytes,
              startMs: startMs + p.startMs,
              durationMs: p.durationMs,
              piece: { offset: p.offset, audioBytes: p.audioBytes, fmt },
            }),
          );
        } else {
          out.push({ uri: file.uri, mime, bytes: file.size, startMs, durationMs: pieces[0].durationMs });
        }
        continue;
      }
    }
    out.push({ uri: file.uri, mime, bytes: file.size, startMs, durationMs: files.length === 1 ? Math.round(lecture.durationSeconds * 1000) : 0 });
  }
  return out;
}

/** Write one piece of a long WAV to a temporary file. */
async function cutToFile(part: PlannedPart, name: string): Promise<File> {
  const piece = part.piece!;
  const temp = new File(Paths.cache, name);
  if (temp.exists) temp.delete();
  temp.create();
  const from = new File(part.uri).open(FileMode.ReadOnly);
  try {
    const to = temp.open(FileMode.WriteOnly);
    try {
      await to.writeBytes(wavHeader(piece.fmt, piece.audioBytes));
      from.offset = piece.offset;
      let left = piece.audioBytes;
      while (left > 0) {
        const bytes = await from.readBytes(Math.min(COPY_BYTES, left));
        if (!bytes.length) throw new BackupRefused('This recording’s file is incomplete.');
        await to.writeBytes(bytes);
        left -= bytes.length;
      }
    } finally {
      to.close();
    }
  } finally {
    from.close();
  }
  return temp;
}

async function sendPart(recordingId: string, seq: number, part: PlannedPart): Promise<RecordingDTO | null> {
  const path = `${BASE}/${enc(recordingId)}/parts/${seq}`;
  const target = await apiRequest<{ uploaded: boolean; direct: boolean; url: string | null }>(`${path}/upload-url`, { method: 'POST' });
  if (target.uploaded || !target.url) return null;

  const file = part.piece ? await cutToFile(part, `upload-${recordingId}-${seq}.wav`) : new File(part.uri);
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), UPLOAD_TIMEOUT_MS);
  let status: number;
  try {
    const res = await file.upload(chunkUri({ seq, url: target.url, direct: target.direct }), {
      httpMethod: 'PUT',
      uploadType: UploadType.BINARY_CONTENT,
      mimeType: part.mime,
      headers: { 'Content-Type': part.mime, ...(target.direct ? {} : { ...APP_HEADERS, Authorization: `Bearer ${await requireAccessToken()}` }) },
      signal: stop.signal,
    });
    status = res.status;
  } catch {
    throw new ApiError('network', 'The upload stopped. It carries on when the connection is back.');
  } finally {
    clearTimeout(timer);
    if (part.piece) {
      try {
        file.delete();
      } catch {
        // the system clears the cache folder
      }
    }
  }
  if (status < 200 || status >= 300) throw new ApiError('network', 'The upload didn’t go through. It will be tried again.', { status });
  return apiRequest<RecordingDTO>(`${path}/complete`, { method: 'POST' });
}

export interface BackupResult {
  id: string;
  /** When Zuri deletes its copy (ISO time). */
  until?: string;
}

/**
 * Send whatever the server doesn't have yet. Resolves once the server has confirmed
 * every piece; null when `wanted` turned false part-way (deleted, or Wi-Fi was lost).
 */
export async function backUpRecording(
  lecture: Lecture,
  title: string,
  wanted: () => boolean,
  onProgress: (fraction: number) => void,
): Promise<BackupResult | null> {
  const plan = await planParts(lecture);
  if (!plan.length) throw new BackupRefused('The recording is no longer on this phone.');
  if (!wanted()) return null;
  const clamp = (ms: number) => Math.min(MAX_MS, Math.max(0, ms));
  let rec = await apiRequest<RecordingDTO>(BASE, {
    method: 'POST',
    body: {
      client_id: lecture.id,
      title: title.slice(0, 300),
      course_code: lecture.courseCode || undefined,
      recorded_at: new Date(new Date(lecture.createdAt).getTime() - lecture.durationSeconds * 1000).toISOString(),
      duration_s: Math.round(clamp(lecture.durationSeconds * 1000) / 1000),
      parts: plan.map((p) => ({ bytes: p.bytes, mime_type: p.mime, start_ms: clamp(p.startMs), duration_ms: clamp(p.durationMs) })),
    },
  });
  if (rec.status !== 'ready') {
    const same = rec.parts.length === plan.length && rec.parts.every((p) => p.bytes === plan[p.seq]?.bytes);
    if (!same) throw new BackupRefused('This recording changed on the phone after its upload started.');
    const total = plan.reduce((n, p) => n + p.bytes, 0);
    let sent = rec.parts.reduce((n, p) => n + (p.uploaded ? p.bytes : 0), 0);
    onProgress(sent / total);
    for (const p of rec.parts.filter((x) => !x.uploaded)) {
      if (!wanted()) return null;
      rec = (await sendPart(rec.id, p.seq, plan[p.seq])) ?? rec;
      sent += p.bytes;
      onProgress(sent / total);
    }
    // A piece finished in an earlier try may have been confirmed since the list was made.
    if (rec.status !== 'ready') rec = await apiRequest<RecordingDTO>(`${BASE}/${enc(rec.id)}`);
    if (rec.status !== 'ready') throw new ApiError('network', 'The upload isn’t complete yet. It will be tried again.');
  }
  return { id: rec.id, until: rec.audio_deleted_at ?? rec.retention_until ?? undefined };
}

/** Why a try failed: carry on later by itself, stop quietly (not switched on), or tell the person. */
export function backupFailure(e: unknown): 'retry' | 'off' | 'refused' {
  if (e instanceof BackupRefused) return 'refused';
  if (e instanceof ApiError) {
    if (e.status === 404) return 'off';
    if (e.status && [403, 410, 413, 415, 422].includes(e.status)) return 'refused';
  }
  return 'retry';
}

// ─── deleting on the server ────────────────────────────────────────────

const REMOVALS_KEY = 'lexi.recordings.removals.v1';

interface Removal {
  /** The phone's lecture id. */
  lectureId: string;
  /** The lecture's study material on Zuri (its transcript or audio), once it has one. */
  materialId?: string;
}

let removals: Promise<Removal[]> | null = null;
/** One list, changed in place, so a removal added while others are being sent is never lost. */
const getRemovals = () => (removals ??= loadJSON<Removal[]>(REMOVALS_KEY).then((r) => (Array.isArray(r) ? r : [])));

/** Remember to delete a lecture's copies on Zuri; sent by flushRemovals, also after being offline. */
export async function queueRemoval(removal: Removal): Promise<void> {
  const list = await getRemovals();
  list.push(removal);
  saveJSON(REMOVALS_KEY, list);
}

/** Forget removals that belonged to an account whose data was cleared from this phone. */
export function clearRemovals(): void {
  removals = Promise.resolve([]);
}

/** Already gone, or refused for good: asking again won't change the answer. */
const settled = (e: unknown) => e instanceof ApiError && [400, 403, 404, 410, 422].includes(e.status ?? 0);

/** Send waiting deletions. One that fails stays queued and doesn't hold up the others. */
export async function flushRemovals(): Promise<void> {
  const list = await getRemovals();
  for (const r of [...list]) {
    try {
      await apiRequest(`${BASE}/${enc(r.lectureId)}`, { method: 'DELETE' }).catch((e) => {
        if (!settled(e)) throw e;
      });
      if (r.materialId) {
        await deleteServerMaterial(r.materialId).catch((e) => {
          if (!settled(e)) throw e;
        });
      }
      list.splice(list.indexOf(r), 1);
      saveJSON(REMOVALS_KEY, list);
    } catch (e) {
      console.warn('[recordings] could not delete the server copy yet', e);
    }
  }
}

// ─── files ─────────────────────────────────────────────────────────────

/** iOS moves the app's folder on an update, so a saved path can point at the old one. Find the file again by name. */
export function currentUri(uri: string | undefined): string | undefined {
  if (!uri || Platform.OS === 'web') return uri;
  try {
    if (new File(uri).exists) return uri;
    const moved = new File(Paths.document, 'lectures', uri.split('/').pop() ?? '');
    return moved.exists ? moved.uri : uri;
  } catch {
    return uri;
  }
}
