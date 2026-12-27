import { ApiError, apiRequest } from '@/services/api-client';
import type { TranscriptSegment } from '@/types/lecture';

/**
 * The final transcript of a recording that is on Zuri (backend: docs/integration/PHONE_RECORDINGS_API.md).
 *
 *   POST /academic/recordings/:id/transcript   ask for it (safe to repeat; after a failure it tries again)
 *   GET  /academic/recordings/:id/transcript   where it stands
 *
 * For lectures recorded without live text. :id may be the phone's own lecture id.
 */
export type RecordingTranscript =
  | { status: 'processing' }
  | { status: 'ready'; segments: TranscriptSegment[] }
  | { status: 'failed'; error: string };

interface TranscriptDTO {
  status: 'none' | 'processing' | 'ready' | 'failed';
  error: string | null;
  transcript: TranscriptSegment[];
}

export const NO_TRANSCRIPT = 'Zuri can’t transcribe this recording yet, so it has no notes.';

export async function recordingTranscript(lectureId: string, ask: boolean): Promise<RecordingTranscript> {
  let res: TranscriptDTO;
  try {
    res = await apiRequest<TranscriptDTO>(`/academic/recordings/${encodeURIComponent(lectureId)}/transcript`, {
      method: ask ? 'POST' : 'GET',
    });
  } catch (e) {
    // The server doesn't have this yet, or no longer has the recording.
    if (e instanceof ApiError && e.status === 404) return { status: 'failed', error: NO_TRANSCRIPT };
    throw e;
  }
  if (res.status === 'ready') {
    return { status: 'ready', segments: res.transcript.map(({ start, end, text }) => ({ start, end, text })) };
  }
  if (res.status === 'processing') return { status: 'processing' };
  return { status: 'failed', error: res.error ?? NO_TRANSCRIPT };
}
