import { createContext, useContext } from 'react';
import { schoolWords, type SchoolWords } from '@/utils/school-words';

/** Filled in by SchoolWordsProvider. Without it, or before the school is known: a university's words. */
export const SchoolWordsContext = createContext<SchoolWords>(schoolWords('university'));

/** The words for the signed-in person's school ("lecturer" or "teacher", "course" or "subject"…). */
export function useSchoolWords(): SchoolWords {
  return useContext(SchoolWordsContext);
}
