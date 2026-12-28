import { FEATURES } from '@/constants/features';
import { useFlag } from '@/services/feature-flags';

/** "Ask classmates" is in this app and on for this student (never at a secondary school: the server decides). */
export function useClassmates(): boolean {
  const on = useFlag('classmates');
  return FEATURES.classmates && on;
}
