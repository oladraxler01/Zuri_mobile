import { NIGERIAN_UNIVERSITIES } from '@/constants/nigerian-universities';

const NIGERIAN = new Set(NIGERIAN_UNIVERSITIES.map((u) => u.name.toLowerCase()));

/**
 * Nigerian universities count 100 to 600 level; everywhere else it's year 1 to 6. Kept as "300L" either way.
 * Not known yet: levels, which is what course codes such as CSC 301 show.
 */
export const usesLevels = (university: string) => !university.trim() || NIGERIAN.has(university.trim().toLowerCase());

/** "300L" → "300 level", or "Year 3" at a university outside Nigeria. */
export function levelLabel(level: string, university: string): string {
  const n = parseInt(level, 10);
  if (usesLevels(university) || !(n >= 100)) return `${level.replace('L', '')} level`;
  return `Year ${Math.floor(n / 100)}`;
}
