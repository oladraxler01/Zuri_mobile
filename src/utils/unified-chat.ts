import type { Paper, ResearchProject } from '@/types/research';
import type { SourceHit } from '@/utils/source-search';
import { askProject, inText } from '@/utils/research';

/**
 * Ask Zuri is the one chat in the app (the round Zuri button, "Ask" on courses,
 * documents, assessments and research projects all open it). Two modes:
 *
 *  - notes:       answers only from the student's own lectures and documents.
 *  - everything:  also their classes, tests, deadlines and recordings, their research
 *                 projects' papers, evidence and notes, and general knowledge.
 *
 * Asking about a recorded lecture while studying it ("Ask about this lecture") is
 * separate: it lives on the lecture and points at moments in the recording.
 */

export type ChatMode = 'notes' | 'everything';

/** Research passages as sources: one project's, or the best across every active project. */
export function researchSources(
  question: string,
  projects: ResearchProject[],
  papersFor: (projectId: string) => Paper[],
  opts: { projectId?: string; limit: number }
): SourceHit[] {
  const pool = opts.projectId ? projects.filter((p) => p.id === opts.projectId) : projects.filter((p) => !p.archived);
  return pool
    .flatMap((p) =>
      askProject(question, p, papersFor(p.id), opts.limit).map((h) => ({
        kind: 'paper' as const,
        id: h.paper.id,
        title: h.paper.title,
        location: `${inText(h.paper)} · ${h.kind === 'evidence' ? 'saved evidence' : h.kind === 'note' ? 'your note' : 'abstract'}`,
        text: h.text.length > 600 ? `${h.text.slice(0, 600).trim()}…` : h.text,
        score: h.score,
      }))
    )
    .sort((a, b) => b.score - a.score)
    .slice(0, opts.limit);
}

/** The question as sent to Zuri's AI, with how to use the sources for this mode. */
export function framedQuestion(question: string, opts: { mode: ChatMode; project?: ResearchProject; hasSources: boolean }): string {
  if (opts.project) {
    return (
      `Research question for my project "${opts.project.title}"${opts.project.question ? ` (${opts.project.question})` : ''}: ${question}\n` +
      'Answer like a careful research assistant. Use only the documents provided, cite each claim with the author-year shown ' +
      '(for example "(Smith, 2020)"), say where the sources disagree, and say plainly if they don’t answer the question.'
    );
  }
  // Notes first: the server answers from the passages it's given. When none match,
  // no passages are sent and it answers from general knowledge (see ask.tsx).
  return question;
}

/**
 * Zuri's server answers only from the passages it's given, and refuses anything
 * they don't cover ("the provided document does not contain…"). We spot that
 * refusal and ask again without passages, for a general answer (BUG-001).
 */
export function looksLikeRefusal(answer: string): boolean {
  const a = answer.toLowerCase().replace(/[’]/g, "'").replace(/\*\*/g, '').trim();
  const sentences = a.split(/(?<=[.!?])\s+/);
  // A refusal says so in its first sentence; a real answer starts with the answer.
  const first = sentences[0] ?? '';
  const declines =
    /\b(i am sorry|i'm sorry|sorry, but|cannot|can't|unable to|not able to|i do not have|i don't have|no information|not (mentioned|covered|included|found)|(does not|doesn't|do not|don't) (contain|cover|mention|include|have)|outside (of )?(the|my|your))/.test(
      first
    );
  // …and puts it down to the passages it was given (first two sentences).
  const blamesSources = /\b(document|documents|context|notes|material|materials|sources|provided|shared|schedule|my purpose)\b/.test(
    sentences.slice(0, 2).join(' ')
  );
  return declines && blamesSources;
}

/** Words that make a question about the student's own schedule. */
const SCHEDULE_WORDS = /\b(class|classes|lecture|lectures|timetable|schedule|today|tomorrow|tonight|week|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|test|tests|exam|exams|quiz|due|deadline|deadlines|assignment|assignments|project|venue|free|busy|next)\b/i;

export function isAboutSchedule(question: string): boolean {
  return SCHEDULE_WORDS.test(question);
}

/**
 * Asked the same thing again in one chat (the last answer didn't help): the
 * server would return its stored answer word for word, so ask for a fresh one (BUG-010).
 */
export function freshIfRepeated(question: string, earlierQuestions: string[]): string {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]/g, '').replace(/\s+/g, ' ').trim();
  const q = norm(question);
  const times = earlierQuestions.filter((e) => norm(e) === q).length;
  return times ? `${question}\n\n(I asked this before${times > 1 ? ` ${times} times` : ''}; explain it differently this time.)` : question;
}
