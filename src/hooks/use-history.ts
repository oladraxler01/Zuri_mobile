import { useMemo } from 'react';
import type { Href } from 'expo-router';
import type { IconName } from '@/components/layers';
import { lectureTitle } from '@/components/lecture/lecture-card';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { useSchoolWords } from '@/context/school-words-context';
import { useHomeMemory } from '@/services/home-memory';

export interface HistoryItem {
  key: string;
  icon: IconName;
  title: string;
  at: string;
  href: Href;
}

/** What was opened last, newest first. Anything deleted since is left out. */
export function useHistory(): HistoryItem[] {
  const { opened } = useHomeMemory();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { state } = useAcademic();
  const words = useSchoolWords();
  return useMemo(
    () =>
      opened.flatMap(({ kind, id, at }): HistoryItem[] => {
        const item = (icon: IconName, title: string) => [{ key: `${kind}:${id}`, icon, title, at, href: `/${kind}/${id}` as Href }];
        if (kind === 'lecture') {
          const l = lectures.find((x) => x.id === id);
          return l ? item('mic-outline', lectureTitle(l, words)) : [];
        }
        if (kind === 'material') {
          const m = materials.find((x) => x.id === id);
          return m ? item('document-text-outline', m.name) : [];
        }
        const c = state.courses.find((x) => x.id === id);
        return c ? item('school-outline', c.title && c.title !== c.code ? `${c.code}, ${c.title}` : c.code) : [];
      }),
    [opened, lectures, materials, state.courses, words],
  );
}
