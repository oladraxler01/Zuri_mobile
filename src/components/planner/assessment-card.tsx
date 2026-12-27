import { ASSESSMENT_KINDS, type Assessment } from '@/types/planner';

export function kindMeta(kind: Assessment['kind']) {
  return ASSESSMENT_KINDS.find((k) => k.key === kind) ?? ASSESSMENT_KINDS[0];
}
