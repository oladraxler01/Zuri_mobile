import { useMemo } from 'react';
import { useAcademic, type CourseItem } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { useProgress } from '@/context/progress-context';
import { courseMastery, type ConceptMastery, type MasteryLevel } from '@/utils/mastery';

export type KnownTopic = ConceptMastery & { course: CourseItem };

const ORDER: Record<MasteryLevel, number> = { weak: 0, developing: 1, strong: 2, new: 3 };

/** What the student knows, topic by topic, the ones to work on first. */
export function useMastery(courseId?: string): KnownTopic[] {
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { events } = useProgress();
  return useMemo(
    () =>
      state.courses
        .filter((c) => !courseId || c.id === courseId)
        .flatMap((course) => courseMastery(course.id, lectures, materials, events).map((m) => ({ ...m, course })))
        .sort((a, b) => ORDER[a.level] - ORDER[b.level] || (a.score ?? 0) - (b.score ?? 0)),
    [state.courses, courseId, lectures, materials, events],
  );
}
