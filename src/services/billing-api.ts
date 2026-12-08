import { apiRequest, ApiError } from '@/services/api-client';

/**
 * Zuri Plus, the paid plan (Backend_zuri_ed MOBILE_API_GUIDE §2.16 AI usage, §2.17 paid plan).
 *
 * Payment happens on Paystack's own page in the system browser. The server
 * turns Plus on only after Paystack confirms the charge, so the app never
 * decides "paid" itself: it always re-reads GET /billing/subscription.
 * Price, plan name and test/live mode come from the server.
 * iOS shows no price, upgrade, buy or manage links at all (App Store rules).
 */

// ─── Types (bare responses) ──────────────────────────────────────

export interface BillingPlan {
  id: 'free' | 'paid' | string;
  name: string;
  price: number;
  price_kobo?: number;
  interval: 'monthly' | string | null;
}

export interface BillingPlans {
  currency: string;
  available: boolean;
  mode: 'test' | 'live' | string;
  plans: BillingPlan[];
}

export type SubscriptionStatus = 'active' | 'attention' | 'cancelled' | 'non-renewing' | 'completed' | string;

export interface Subscription {
  status: SubscriptionStatus;
  active: boolean;
  paid_until: string | null;
  renews: boolean;
  can_manage: boolean;
}

export interface SubscriptionState {
  plan: 'free' | 'paid' | string;
  mode?: string;
  subscription: Subscription | null;
}

export interface CheckoutSession {
  authorization_url: string;
  reference: string;
  amount: number;
  currency: string;
  mode: string;
}

export type AIUsageState = 'ok' | 'nearly_used' | 'used_today' | 'used' | string;

export interface AIUsage {
  plan: string;
  used_percent: number;
  state: AIUsageState;
  resets_at: string;
  today_resets_at?: string;
}

// ─── Requests ────────────────────────────────────────────────────

export const getPlans = () => apiRequest<BillingPlans>('/billing/plans');
export const getSubscription = () => apiRequest<SubscriptionState>('/billing/subscription');
export const startCheckout = () => apiRequest<CheckoutSession>('/billing/checkout', { method: 'POST' });
export const getManageLink = () => apiRequest<{ link: string }>('/billing/subscription/manage-link', { method: 'POST' });
export const cancelSubscription = () => apiRequest<SubscriptionState>('/billing/subscription/cancel', { method: 'POST' });
export const getAIUsage = () => apiRequest<AIUsage>('/ai-usage');

/** Where Paystack's "Back to Zuri" button sends the browser (app scheme from app.json). */
export const BILLING_RETURN_URL = 'leximobile://billing/done';

// ─── Formatting ──────────────────────────────────────────────────

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2027-01-10T09:21:47Z" → "10 Jan 2027", in the phone's local date. */
export function formatPlanDate(iso: string | null | undefined): string {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

/** 1500, "monthly" → "₦1,500 / month". */
export function formatPrice(price: number, interval: string | null, currency = 'NGN'): string {
  const symbol = currency === 'NGN' ? '₦' : `${currency} `;
  const amount = Math.round(price).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const per = interval === 'monthly' ? ' / month' : interval === 'yearly' || interval === 'annually' ? ' / year' : '';
  return `${symbol}${amount}${per}`;
}

// ─── What to show ────────────────────────────────────────────────

/**
 * The student's plan, from GET /billing/subscription. `plan` is the truth:
 * - free (or never paid, or the subscription ended) → the upgrade button
 * - active → "Zuri Plus · renews {date}" + Manage
 * - attention → the last renewal failed: "Update card"
 * - ending (cancelled / non-renewing) → "Zuri Plus until {date}"
 * - plus → paid without subscription details (set by an admin, or ended
 *   but not yet switched back): just "Zuri Plus"
 */
export type PlanStatus =
  | { kind: 'free' }
  | { kind: 'active'; until: string; canManage: boolean }
  | { kind: 'attention'; until: string; canManage: boolean }
  | { kind: 'ending'; until: string }
  | { kind: 'plus' };

export function planStatus(state: SubscriptionState | null | undefined): PlanStatus {
  if (!state || state.plan !== 'paid') return { kind: 'free' };
  const s = state.subscription;
  if (!s || s.active === false || s.status === 'completed') return { kind: 'plus' };
  const until = formatPlanDate(s.paid_until);
  if (s.status === 'active') return { kind: 'active', until, canManage: !!s.can_manage };
  if (s.status === 'attention') return { kind: 'attention', until, canManage: !!s.can_manage };
  if (s.status === 'cancelled' || s.status === 'non-renewing') return { kind: 'ending', until };
  return { kind: 'plus' };
}

export type Platform = 'ios' | 'android' | 'web' | string;

export interface PlanView {
  /** Plan name to show ("Free" from the server, or "Zuri Plus"). */
  planName: string;
  /** The status line under the name, or null. */
  statusLine: string | null;
  /** "Payment failed…" is shown as a warning (icon + words). */
  warning: boolean;
  /** "₦1,500 / month", or null when not shown. */
  priceLabel: string | null;
  showUpgrade: boolean;
  /** Manage link button label ("Manage" / "Update card"), or null when hidden. */
  manageLabel: string | null;
  showCancel: boolean;
  /** Small "Test payments" tag. */
  showTestTag: boolean;
}

/**
 * Everything the plan screen shows, from the server's answers and the platform.
 * On iOS: plan name and the usage meter only; no price, upgrade, manage or cancel.
 * `upgradeOff` is set after a billing_not_configured answer.
 */
export function planView(
  platform: Platform,
  plans: BillingPlans | null,
  state: SubscriptionState | null,
  upgradeOff = false
): PlanView {
  const status = planStatus(state);
  const ios = platform === 'ios';
  const free = plans?.plans.find((p) => p.id === 'free');
  const paid = plans?.plans.find((p) => p.id === 'paid');

  const view: PlanView = {
    planName: status.kind === 'free' ? free?.name || 'Free' : 'Zuri Plus',
    statusLine: null,
    warning: false,
    priceLabel: null,
    showUpgrade: false,
    manageLabel: null,
    showCancel: false,
    showTestTag: false,
  };

  if (ios) return view;

  switch (status.kind) {
    case 'free': {
      const canBuy = !!plans?.available && !!paid && !upgradeOff;
      view.showUpgrade = canBuy;
      view.priceLabel = canBuy && paid ? formatPrice(paid.price, paid.interval, plans?.currency) : null;
      break;
    }
    case 'active':
      view.statusLine = status.until ? `Zuri Plus · renews ${status.until}` : 'Zuri Plus';
      view.manageLabel = status.canManage ? 'Manage' : null;
      view.showCancel = true;
      break;
    case 'attention':
      view.statusLine = 'Payment failed. Update your card to keep Zuri Plus';
      view.warning = true;
      view.manageLabel = status.canManage ? 'Update card' : null;
      view.showCancel = true;
      break;
    case 'ending':
      view.statusLine = status.until ? `Zuri Plus until ${status.until}` : 'Zuri Plus';
      break;
    case 'plus':
      view.statusLine = 'Zuri Plus';
      break;
  }
  view.showTestTag = (plans?.mode ?? state?.mode) === 'test' && (view.showUpgrade || status.kind !== 'free');
  return view;
}

/** The confirm line before cancelling. */
export function cancelMessage(state: SubscriptionState | null): string {
  const until = formatPlanDate(state?.subscription?.paid_until);
  return until ? `You’ll keep it until ${until}.` : 'You’ll keep it until the end of the month you paid for.';
}

/** What the meter says, from GET /ai-usage. Never dollars, tokens or request counts. */
export function usageView(u: AIUsage): { percent: number; line: string; warning: boolean } {
  const percent = Math.max(0, Math.min(100, Math.round(Number(u.used_percent) || 0)));
  const resets = formatPlanDate(u.resets_at);
  switch (u.state) {
    case 'nearly_used':
      return { percent, line: 'You’ve used most of this month’s AI', warning: true };
    case 'used_today':
      return { percent, line: 'You’ve used today’s AI. It’s back tomorrow.', warning: true };
    case 'used':
      return { percent, line: resets ? `You’ve used this month’s AI. It resets on ${resets}.` : 'You’ve used this month’s AI.', warning: true };
    default:
      return { percent, line: resets ? `${percent}% used · resets ${resets}` : `${percent}% used`, warning: false };
  }
}

// ─── After the browser closes ────────────────────────────────────

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Re-read the plan until the server says "paid": up to `tries` reads, `intervalMs`
 * apart (6 × 5 s ≈ 30 s). The webhook can land a little after the browser closes.
 * A failed read counts as "not yet". Returns the last answer (null if none worked).
 */
export async function pollForPlus(opts: {
  read?: () => Promise<SubscriptionState>;
  tries?: number;
  intervalMs?: number;
  wait?: (ms: number) => Promise<void>;
  /** Stop early (e.g. the screen closed). */
  cancelled?: () => boolean;
} = {}): Promise<{ paid: boolean; state: SubscriptionState | null }> {
  const { read = getSubscription, tries = 6, intervalMs = 5000, wait = sleep, cancelled } = opts;
  let last: SubscriptionState | null = null;
  for (let i = 0; i < tries; i++) {
    if (cancelled?.()) break;
    try {
      last = await read();
      if (last.plan === 'paid') return { paid: true, state: last };
    } catch {
      // keep checking
    }
    if (i < tries - 1) await wait(intervalMs);
  }
  return { paid: false, state: last };
}

// ─── Errors ──────────────────────────────────────────────────────

export type BillingErrorAction =
  | { action: 'reread' }
  | { action: 'hide-upgrade' }
  | { action: 'message'; message: string };

/** What to do with a failed billing call, by the server's error.code. Never retries checkout. */
export function billingErrorAction(e: unknown): BillingErrorAction {
  const code = e instanceof ApiError ? e.code : (e as { code?: string } | null)?.code;
  switch (code) {
    case 'already_subscribed':
    case 'no_subscription':
      return { action: 'reread' };
    case 'billing_not_configured':
      return { action: 'hide-upgrade' };
    case 'email_required':
      return { action: 'message', message: 'Add an email address to your account to upgrade.' };
    case 'payment_provider_error':
      return { action: 'message', message: 'Couldn’t reach the payment service. Try again in a moment.' };
  }
  const message = e instanceof Error && e.message ? e.message : 'Something went wrong. Try again in a moment.';
  return { action: 'message', message };
}
