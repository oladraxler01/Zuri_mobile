import { askZuriStream, type ConversationSave } from '@/services/ai-api';
import { current as currentQuota, QUOTA_EXHAUSTED_MESSAGE } from '@/services/ai-quota';
import { answerLocally, buildAssistantContext, type AssistantData } from '@/utils/assistant';
import { searchSources } from '@/utils/source-search';
import { isAboutSchedule, looksLikeRefusal } from '@/utils/unified-chat';
import { voiceQuestion } from '@/utils/voice-turns';
import type { AskFn } from './conversation';

/**
 * Answers a spoken question the way Ask Zuri (Everything) answers a typed one:
 * - questions about their own day are answered on the phone, straight away
 * - otherwise the best passages from their lectures and notes go with the
 *   question, and the AI is asked for a short answer that reads well aloud
 * - if the passages don't cover it, it asks again for a general answer
 */
export function createVoiceAsk(opts: {
  data: () => AssistantData & {
    materials: Parameters<typeof searchSources>[1]['materials'];
  };
  /** The server-side save for this turn (Ask history), or undefined. */
  save?: (question: string) => ConversationSave | undefined;
  /** The conversation id, so follow-ups stay in one chat. */
  conversationId?: () => string | undefined;
}): AskFn {
  return async (question, history, onText, signal) => {
    const data = opts.data();
    const local = answerLocally(question, data);
    if (local) {
      onText(local);
      return local;
    }
    const hits = searchSources(question, { lectures: data.lectures, materials: data.materials }, {}, 4).slice(0, 4);
    const chunks = hits.map((h) => `${h.title}${h.courseCode ? ` (${h.courseCode})` : ''}, ${h.location}:\n${h.text}`);
    if (isAboutSchedule(question)) chunks.unshift(buildAssistantContext(data));
    const asked = voiceQuestion(question);
    // With passages attached the server may refuse ("the documents don't cover this").
    // Hold the first two sentences back so a refusal is never read aloud: stop it and
    // ask again for a general answer.
    const first = new AbortController();
    const forward = () => first.abort();
    signal.addEventListener('abort', forward);
    let released = !chunks.length;
    let refused = false;
    const gate = (soFar: string) => {
      if (released) return onText(soFar);
      if (soFar.split(/(?<=[.!?])\s+/).length < 3 && soFar.length < 300) return;
      if (looksLikeRefusal(soFar)) {
        refused = true;
        first.abort();
        return;
      }
      released = true;
      onText(soFar);
    };
    let answer: string;
    try {
      answer = await askZuriStream(asked, chunks, history, gate, opts.conversationId?.(), opts.save?.(question), first.signal);
    } finally {
      signal.removeEventListener('abort', forward);
    }
    if (signal.aborted) return answer;
    if (refused || (chunks.length && looksLikeRefusal(answer))) {
      answer = await askZuriStream(asked, [], [], onText, undefined, undefined, signal);
    } else if (!released) {
      onText(answer);
    }
    return answer;
  };
}

/** Today's AI requests are used up: the message to say, else null. */
export function voiceQuotaMessage(): string | null {
  const q = currentQuota();
  return q && q.remaining <= 0 ? QUOTA_EXHAUSTED_MESSAGE() : null;
}

export function isQuotaError(e: unknown): boolean {
  return e instanceof Error && /quota|AI requests/i.test(e.message);
}
