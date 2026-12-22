import { apiRequest, ApiError } from '@/services/api-client';

/**
 * Zuri Plus, the paid plan (Backend_zuri_ed MOBILE_API_GUIDE §2.16 AI usage, §2.17 paid plan).
 *
 * Who pays where:
 * - iPhone and Android: students buy inside the app through Apple / Google
 *   (src/services/store-billing.ts). The app sends the store's proof to
 *   POST /billing/iap/verify and only then finishes the transaction.
 * - Web: Paystack's own page. Paystack is never opened from the phone apps.
 * - Universities: contracts paid to Zuri on the website; their students get
 *   Plus with `source: 'institution'` and never see a price or buy button.
 * The server decides "paid": the app always re-reads GET /billing/subscription.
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
  /** Paystack checkout (web) is set up. */
  available: boolean;
  mode: 'test' | 'live' | string;
  plans: BillingPlan[];
  /** Apple / Google in-app subscription. Missing or available:false: the phones show no buy button. */
  iap?: { available: boolean; ios_product_id?: string; android_product_id?: string } | null;
}

/** Where a student's Plus comes from. */
export type PlanSource = 'paystack' | 'apple' | 'google' | 'institution' | 'trial' | null;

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
  source?: PlanSource | string;
  /** For source 'institution': "University of Lagos". */
  institution_name?: string | null;
  /** Their university covers Plus but they also pay Apple / Google: tell them to cancel in the store. */
  double_paying?: boolean;
}

/** The free trial and at most one message about the plan, chosen by the server (MOBILE_API_GUIDE §2.17). */
export interface PlanJourney {
  enabled: boolean;
  trial: { active: boolean; ends_at: string; days_left: number } | null;
  /** Plus can be bought in this app right now. */
  can_upgrade: boolean;
  message: { id: string; kind: string; title: string; body: string } | null;
}

export interface StorePurchaseProof {
  platform: 'ios' | 'android';
  product_id: string;
  /** iOS: the signed transaction (JWS). Android: the Play purchase token. */
  purchase_token: string;
  transaction_id?: string;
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
/** The first call starts the account's one free trial. */
export const getPlanJourney = () => apiRequest<PlanJourney>('/billing/journey');
export const closePlanMessage = (id: string) => apiRequest<void>('/billing/journey/close', { method: 'POST', body: { id } });
export const startCheckout = () => apiRequest<CheckoutSession>('/billing/checkout', { method: 'POST' });
export const getManageLink = () => apiRequest<{ link: string }>('/billing/subscription/manage-link', { method: 'POST' });
export const cancelSubscription = () => apiRequest<SubscriptionState>('/billing/subscription/cancel', { method: 'POST' });
export const getAIUsage = () => apiRequest<AIUsage>('/ai-usage');
/** The server checks the purchase with Apple / Google and turns Plus on. Returns the new plan. */
export const verifyStorePurchase = (proof: StorePurchaseProof) =>
  apiRequest<SubscriptionState>('/billing/iap/verify', { method: 'POST', body: proof });

/** Students whose university pays: add the school email the university listed. */
export const sendSchoolEmailCode = (email: string) =>
  apiRequest<{ sent: boolean; email: string; expires_in_seconds: number }>('/billing/school-email', { method: 'POST', body: { email } });
export const verifySchoolEmail = (email: string, code: string) =>
  apiRequest<{ linked_seats: number; merge: unknown; subscription: SubscriptionState }>('/billing/school-email/verify', {
    method: 'POST',
    body: { email, code },
  });

/** Plain words for the school-email errors. */
export function schoolEmailError(e: unknown): string {
  const code = e instanceof ApiError ? e.code : undefined;
  switch (code) {
    case 'no_seat_for_email':
      return 'Your university hasn’t added this email yet. Check the spelling, or ask your university’s Zuri contact.';
    case 'already_your_email':
      return 'This is already your account’s email. Your university’s plan applies as soon as they add you.';
    case 'too_many_codes':
      return 'Too many codes asked for. Try again in an hour.';
    case 'wrong_code':
      return 'That code isn’t right. Check the email and try again.';
    case 'code_expired':
      return 'That code has expired. Ask for a new one.';
  }
  return e instanceof Error && e.message ? e.message : 'Something went wrong. Try again in a moment.';
}

/** The store product id: from the server, or the default set up in both stores. */
export const DEFAULT_STORE_PRODUCT_ID = 'zuri_plus_monthly';
export function storeProductId(platform: string, plans: BillingPlans | null): string {
  const iap = plans?.iap;
  const id = platform === 'ios' ? iap?.ios_product_id : iap?.android_product_id;
  return id || DEFAULT_STORE_PRODUCT_ID;
}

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
  /** Manage button label, or null when hidden. */
  manageLabel: string | null;
  /** Where Manage goes: Paystack's page (web) or the App Store / Google Play subscriptions page. */
  manageTarget: 'paystack' | 'store' | null;
  showCancel: boolean;
  /** "Restore purchases" (phones, App Store rule for subscriptions). */
  showRestore: boolean;
  /** The renewal terms with Terms and Privacy links, next to the store buy button. */
  showStoreTerms: boolean;
  /** Small "Test payments" tag. */
  showTestTag: boolean;
}

const STORE_NAME: Record<string, string> = { apple: 'the App Store', google: 'Google Play' };

/**
 * Everything the plan screen shows, from the server's answers and the platform.
 * - iPhone / Android: buy through the store (`storePrice` is the store's own price,
 *   null until the product loads), Manage opens the store's subscriptions page.
 *   Plus bought elsewhere is shown, with no links to other ways to pay.
 * - Web: Paystack upgrade, Manage and Cancel as before.
 * - University seat: "provided by …", nothing to buy or manage.
 * `upgradeOff` is set after a billing_not_configured answer.
 */
export function planView(
  platform: Platform,
  plans: BillingPlans | null,
  state: SubscriptionState | null,
  upgradeOff = false,
  storePrice: string | null = null
): PlanView {
  const status = planStatus(state);
  const phone = platform === 'ios' || platform === 'android';
  const myStore = platform === 'ios' ? 'apple' : platform === 'android' ? 'google' : null;
  const source = state?.source ?? null;
  const free = plans?.plans.find((p) => p.id === 'free');
  const paid = plans?.plans.find((p) => p.id === 'paid');
  const storeOn = phone && !!plans?.iap?.available;

  const view: PlanView = {
    planName: status.kind === 'free' ? free?.name || 'Free' : 'Zuri Plus',
    statusLine: null,
    warning: false,
    priceLabel: null,
    showUpgrade: false,
    manageLabel: null,
    manageTarget: null,
    showCancel: false,
    showRestore: false,
    showStoreTerms: false,
    showTestTag: false,
  };

  // The free trial is Plus today, and still something to upgrade from.
  const trial = status.kind !== 'free' && source === 'trial';
  if (trial) {
    const ends = formatPlanDate(state?.subscription?.paid_until);
    view.statusLine = ends ? `Free trial until ${ends}. You won’t be charged.` : 'Free trial. You won’t be charged.';
  }

  if (status.kind === 'free' || trial) {
    if (phone) {
      view.showUpgrade = storeOn && !!storePrice && !upgradeOff;
      view.priceLabel = view.showUpgrade ? `${storePrice} / month` : null;
      view.showStoreTerms = view.showUpgrade;
      view.showRestore = storeOn;
    } else {
      const canBuy = !!plans?.available && !!paid && !upgradeOff;
      view.showUpgrade = canBuy;
      view.priceLabel = canBuy && paid ? formatPrice(paid.price, paid.interval, plans?.currency) : null;
      view.showTestTag = plans?.mode === 'test' && canBuy;
    }
    return view;
  }

  // A university seat.
  if (source === 'institution') {
    view.statusLine = `Zuri Plus · provided by ${state?.institution_name || 'your university'}`;
    if (state?.double_paying && phone) {
      view.statusLine = `Your university already gives you Zuri Plus. Cancel your subscription in ${platform === 'ios' ? 'the App Store' : 'Google Play'} so you don’t pay twice.`;
      view.warning = true;
      view.manageLabel = 'Manage subscription';
      view.manageTarget = 'store';
    }
    return view;
  }

  // Bought through Apple or Google.
  if (source === 'apple' || source === 'google') {
    const until = status.kind === 'active' || status.kind === 'attention' || status.kind === 'ending' ? status.until : '';
    if (status.kind === 'active') view.statusLine = until ? `Zuri Plus · renews ${until}` : 'Zuri Plus';
    else if (status.kind === 'ending') view.statusLine = until ? `Zuri Plus until ${until}` : 'Zuri Plus';
    else if (status.kind === 'attention') {
      view.statusLine = `Payment failed. Update your payment method in ${STORE_NAME[source]} to keep Zuri Plus`;
      view.warning = true;
    } else view.statusLine = 'Zuri Plus';
    if (source === myStore) {
      view.manageLabel = status.kind === 'attention' ? 'Update payment' : 'Manage subscription';
      view.manageTarget = 'store';
    } else if (!phone || status.kind === 'attention') {
      view.statusLine += status.kind === 'attention' ? '' : ` · through ${STORE_NAME[source]}`;
    }
    return view;
  }

  // Paystack (or set by an admin). On the phones: shown, with no links to the website.
  switch (status.kind) {
    case 'active':
      view.statusLine = status.until ? `Zuri Plus · renews ${status.until}` : 'Zuri Plus';
      if (!phone) {
        view.manageLabel = status.canManage ? 'Manage' : null;
        view.manageTarget = view.manageLabel ? 'paystack' : null;
        view.showCancel = true;
      }
      break;
    case 'attention':
      view.statusLine = 'Payment failed. Update your card to keep Zuri Plus';
      view.warning = true;
      if (!phone) {
        view.manageLabel = status.canManage ? 'Update card' : null;
        view.manageTarget = view.manageLabel ? 'paystack' : null;
        view.showCancel = true;
      }
      break;
    case 'ending':
      view.statusLine = status.until ? `Zuri Plus until ${status.until}` : 'Zuri Plus';
      break;
    case 'plus':
      view.statusLine = 'Zuri Plus';
      break;
  }
  view.showTestTag = !phone && (plans?.mode ?? state?.mode) === 'test';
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
    case 'purchase_owned_by_other_account':
      return { action: 'message', message: 'This purchase belongs to another Zuri account. Sign in to that account to use it.' };
    case 'store_unavailable':
    case 'iap_not_configured':
      return { action: 'message', message: 'We couldn’t confirm your purchase just now. It’s safe: tap Restore purchases in a few minutes.' };
    case 'sandbox_purchase':
      return { action: 'message', message: 'That was a test purchase, so it can’t turn on Zuri Plus here.' };
    case 'unknown_product':
    case 'purchase_invalid':
      return { action: 'message', message: 'The store couldn’t confirm this purchase. Try Restore purchases, or contact support.' };
    case 'email_required':
      return { action: 'message', message: 'Add an email address to your account to upgrade.' };
    case 'payment_provider_error':
      return { action: 'message', message: 'Couldn’t reach the payment service. Try again in a moment.' };
  }
  const message = e instanceof Error && e.message ? e.message : 'Something went wrong. Try again in a moment.';
  return { action: 'message', message };
}
