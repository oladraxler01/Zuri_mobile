import { getNotificationPermission } from '@/services/notifications';
import { loadJSON, saveJSON } from '@/utils/storage';

/**
 * When to show "What notifications do for you" (app/permissions/notifications).
 *
 * The phone's own question can be asked only once or twice ever, so Zuri explains first, and asks
 * the phone only when the student taps "Turn on". "Not now" is respected: it's offered again after
 * 3 days, then after 2 weeks, then never. Settings → Reminders always has it.
 * Kept for the phone, not the account, like the permission itself.
 */
interface Offer {
  /** First time Home was open without permission. */
  seen: number;
  /** Times shown, and when last. */
  times: number;
  last: number;
}

const KEY = 'zuri.notification-offer.v1';
const DAY = 24 * 60 * 60 * 1000;
/** Days to wait after each time it was shown. */
const WAIT = [3, 14];

/** `useful`: there is something to be told about (a class, a deadline, a lecture). Without it, from the second day. */
export async function shouldOffer(useful: boolean, now = Date.now()): Promise<boolean> {
  const perm = await getNotificationPermission().catch(() => 'unsupported');
  if (perm === 'granted' || perm === 'unsupported') return false;
  const o = await loadJSON<Offer>(KEY);
  if (!o) await saveJSON(KEY, { seen: now, times: 0, last: 0 });
  const { seen, times, last } = o ?? { seen: now, times: 0, last: 0 };
  if (!times) return useful || now - seen >= DAY;
  return times <= WAIT.length && now - last >= WAIT[times - 1] * DAY;
}

export async function noteOffered(now = Date.now()): Promise<void> {
  const o = await loadJSON<Offer>(KEY);
  await saveJSON(KEY, { seen: o?.seen ?? now, times: (o?.times ?? 0) + 1, last: now });
}
