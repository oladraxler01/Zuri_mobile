import type { AreaSync } from '@/services/phase3/engine';
import { conversationsSync } from '@/services/phase3/conversations';
import { feedSync } from '@/services/phase3/feed';
import { plannerSync } from '@/services/phase3/planner';
import { profileSync } from '@/services/phase3/profile';
import { progressSync } from '@/services/phase3/progress';
import { researchSync } from '@/services/phase3/research';

export { onSyncStatusChange } from '@/services/phase3/engine';

export const ALL_SYNCS: AreaSync[] = [conversationsSync, plannerSync, feedSync, researchSync, progressSync, profileSync];

export interface SyncSummary {
  /** local writes not yet on the server, across every area */
  pending: number;
  /** an area's last attempt failed (it keeps retrying on its own) */
  failing: boolean;
}

export function syncSummary(syncs: AreaSync[] = ALL_SYNCS): SyncSummary {
  let pending = 0;
  let failing = false;
  for (const s of syncs) {
    pending += s.pendingCount();
    if (s.status === 'error') failing = true;
  }
  return { pending, failing };
}
