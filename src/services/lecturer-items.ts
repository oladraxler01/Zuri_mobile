import type { Announcement, LecturerQuiz, PublishedAssessment, RevisionPack } from '@/context/lecturer-context';
import type { AssessmentKind } from '@/types/planner';
import type { ItemKind, LecturerItemDTO } from '@/services/lecturer-api';

/**
 * How each thing a lecturer makes maps to the server's item shape
 * (/academic/lecturer/courses/:id/<kind>). The phone's id is sent as client_id,
 * and the server accepts it as the item's ref, so local ids stay stable.
 */

export interface SyncFlag {
  /** false: changed on this phone and not yet saved to the server */
  synced?: boolean;
}

type LocalOf = {
  announcement: Announcement;
  quiz: LecturerQuiz;
  revision_pack: RevisionPack;
  assessment: PublishedAssessment;
};

/** The lecturer-context state key holding each kind. */
export const STATE_KEY = {
  announcement: 'announcements',
  quiz: 'quizzes',
  revision_pack: 'packs',
  assessment: 'assessments',
} as const satisfies Record<ItemKind, string>;

export const ITEM_KINDS: ItemKind[] = ['announcement', 'quiz', 'revision_pack', 'assessment'];

const ASSESSMENT_KINDS: AssessmentKind[] = ['assignment', 'test', 'exam', 'project'];

export function itemBody<K extends ItemKind>(kind: K, item: LocalOf[K]): Record<string, unknown> {
  switch (kind) {
    case 'announcement': {
      const a = item as Announcement;
      return { client_id: a.id, title: a.title, body: a.body, important: a.important };
    }
    case 'quiz': {
      const q = item as LecturerQuiz;
      return {
        client_id: q.id,
        title: q.title,
        source: q.source,
        status: q.status,
        questions: q.questions.map((x) => ({
          id: x.id,
          prompt: x.question,
          options: x.options,
          answer_index: x.correctIndex,
          ...(x.explanation ? { explanation: x.explanation } : {}),
        })),
      };
    }
    case 'revision_pack': {
      const p = item as RevisionPack;
      return { client_id: p.id, title: p.title, sections: p.sections, status: p.published ? 'published' : 'draft' };
    }
    case 'assessment': {
      const a = item as PublishedAssessment;
      return {
        client_id: a.id,
        title: a.title,
        kind: a.kind,
        due_at: a.dueAt,
        venue: a.venue ?? null,
        weight: a.weight ?? null,
        instructions: a.instructions ?? null,
        status: 'published', // the phone only makes published assessments
      };
    }
  }
  return {};
}

export function itemFromDTO(kind: ItemKind, d: LecturerItemDTO, courseId: string): (LocalOf[ItemKind] & SyncFlag) | null {
  const base = { id: d.client_id || d.id, courseId, title: d.title, createdAt: d.created_at ?? new Date().toISOString(), synced: true };
  switch (kind) {
    case 'announcement':
      return { ...base, body: d.body ?? '', important: !!d.important };
    case 'quiz':
      return {
        ...base,
        source: d.source ?? '',
        status: d.status,
        questions: (d.questions ?? []).map((q) => ({
          id: q.id,
          question: q.prompt,
          options: q.options,
          correctIndex: q.answer_index,
          explanation: q.explanation ?? '',
        })),
      };
    case 'revision_pack':
      return { ...base, sections: d.sections ?? [], published: d.status === 'published' };
    case 'assessment': {
      const k = ASSESSMENT_KINDS.find((x) => x === d.assessment_kind);
      if (!k || !d.due_at) return null;
      return {
        ...base,
        kind: k,
        dueAt: d.due_at,
        venue: d.venue ?? undefined,
        weight: d.weight ?? undefined,
        instructions: d.instructions ?? undefined,
      };
    }
  }
  return null;
}
