import { apiRequest } from '@/services/api-client';

/**
 * How you learn, phase 1 (Backend MOBILE_API_GUIDE, "How you learn"; flag "how_you_learn_v1").
 * When Zuri explains something from the student's notes, the server notes the topic, what they
 * knew before and how it was taught, and asks about it again days later in the question of the day.
 * Nothing here may ever stop an answer: every call gives up quietly.
 */

export interface LessonCheck {
  question: string;
  options: string[];
}

export interface Lesson {
  id: string;
  topic: string;
  /** One quick question first: only when Zuri has no idea how well they know it. */
  check: LessonCheck | null;
}

/** They are asking to be taught, not for a quick fact. Same words as the server's ai_service/tools/reply_style.py. */
const TEACH =
  /\b(explain\w*|why|how (?:does|do|did|is|are|can|come|would|should)|teach me|walk me through|break (?:it|this|that)? ?down|step[- ]by[- ]step|in (?:more )?detail|more detail\w*|detailed|elaborate|expand on|go deeper|tell me more|more about|help me understand|i don['’]?t (?:get|understand)|what does .+ mean)\b/i;

export const asksToBeTaught = (question: string) => TEACH.test(question);

/** Longest wait for the quick question. After that Zuri just answers. */
const WAIT_MS = 10_000;

export async function startLesson(courseId: string, question: string, passages: string[]): Promise<Lesson | null> {
  try {
    const res = await apiRequest<{ lesson: Lesson | null }>('/academic/teaching/lessons', {
      method: 'POST',
      body: { course_id: courseId, question: question.replace(/’/g, "'"), passages },
      timeoutMs: WAIT_MS,
    });
    return res.lesson;
  } catch {
    return null;
  }
}

/** `choice` null: "Just explain it". */
export function answerLessonCheck(lessonId: string, choice: number | null): void {
  apiRequest(`/academic/teaching/lessons/${lessonId}/check`, { method: 'POST', body: { choice } }).catch(() => {});
}

/** Chat explains first. Letting the student try first comes with phase 2. */
export function noteTaught(lessonId: string): void {
  apiRequest(`/academic/teaching/lessons/${lessonId}/taught`, { method: 'POST', body: { method: 'explain_first' } }).catch(() => {});
}
