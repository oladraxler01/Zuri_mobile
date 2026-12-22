import { ApiError } from '@/services/api-client';
import {
  billingErrorAction,
  cancelMessage,
  formatPlanDate,
  formatPrice,
  planStatus,
  planView,
  pollForPlus,
  usageView,
  type BillingPlans,
  type SubscriptionState,
} from '@/services/billing-api';

jest.mock('@/services/api-client', () => {
  class ApiError extends Error {
    kind: string;
    status?: number;
    code?: string;
    constructor(kind: string, message: string, extra?: { status?: number; code?: string }) {
      super(message);
      this.kind = kind;
      this.status = extra?.status;
      this.code = extra?.code;
    }
  }
  return { apiRequest: jest.fn(), ApiError };
});

const plans: BillingPlans = {
  currency: 'NGN',
  available: true,
  mode: 'test',
  plans: [
    { id: 'free', name: 'Free', price: 0, interval: null },
    { id: 'paid', name: 'Zuri Plus (monthly)', price: 1500, price_kobo: 150000, interval: 'monthly' },
  ],
};

// Midday UTC, so the local date is the same in any test machine's time zone.
const UNTIL = '2027-01-10T12:00:00Z';
const paid = (status: string, extra: Partial<NonNullable<SubscriptionState['subscription']>> = {}): SubscriptionState => ({
  plan: 'paid',
  mode: 'test',
  subscription: { status, active: true, paid_until: UNTIL, renews: status === 'active', can_manage: true, ...extra },
});
const free: SubscriptionState = { plan: 'free', mode: 'test', subscription: null };

describe('formatting', () => {
  it('formats the price from the server', () => {
    expect(formatPrice(1500, 'monthly')).toBe('₦1,500 / month');
    expect(formatPrice(25000, 'monthly')).toBe('₦25,000 / month');
  });

  it('formats dates like 10 Jan 2027', () => {
    expect(formatPlanDate(UNTIL)).toBe('10 Jan 2027');
    expect(formatPlanDate(null)).toBe('');
    expect(formatPlanDate('not a date')).toBe('');
  });
});

describe('planStatus', () => {
  it('maps each subscription status', () => {
    expect(planStatus(free)).toEqual({ kind: 'free' });
    expect(planStatus(paid('active'))).toEqual({ kind: 'active', until: '10 Jan 2027', canManage: true });
    expect(planStatus(paid('attention'))).toEqual({ kind: 'attention', until: '10 Jan 2027', canManage: true });
    expect(planStatus(paid('cancelled'))).toEqual({ kind: 'ending', until: '10 Jan 2027' });
    expect(planStatus(paid('non-renewing'))).toEqual({ kind: 'ending', until: '10 Jan 2027' });
  });

  it('shows the upgrade when the plan is free, whatever the old subscription says', () => {
    expect(planStatus({ plan: 'free', subscription: { status: 'completed', active: false, paid_until: UNTIL, renews: false, can_manage: false } })).toEqual({ kind: 'free' });
    expect(planStatus({ plan: 'free', subscription: { status: 'active', active: false, paid_until: UNTIL, renews: false, can_manage: true } })).toEqual({ kind: 'free' });
    expect(planStatus(null)).toEqual({ kind: 'free' });
  });

  it('shows plain Zuri Plus when paid without live subscription details', () => {
    expect(planStatus({ plan: 'paid', subscription: null })).toEqual({ kind: 'plus' });
    expect(planStatus(paid('completed', { active: false }))).toEqual({ kind: 'plus' });
  });
});

describe('planView on the web (Paystack)', () => {
  it('free: upgrade button with the server price and a test tag', () => {
    expect(planView('web', plans, free)).toMatchObject({
      planName: 'Free',
      showUpgrade: true,
      priceLabel: '₦1,500 / month',
      showTestTag: true,
      manageLabel: null,
      showCancel: false,
      showRestore: false,
    });
  });

  it('hides the upgrade when payments are not available or not configured', () => {
    expect(planView('web', { ...plans, available: false }, free)).toMatchObject({ showUpgrade: false, priceLabel: null, showTestTag: false });
    expect(planView('web', plans, free, true)).toMatchObject({ showUpgrade: false, priceLabel: null });
    expect(planView('web', null, free)).toMatchObject({ showUpgrade: false, priceLabel: null });
  });

  it('no test tag in live mode', () => {
    expect(planView('web', { ...plans, mode: 'live' }, free).showTestTag).toBe(false);
  });

  it('active: renews line, Manage and Cancel', () => {
    expect(planView('web', plans, paid('active'))).toMatchObject({
      planName: 'Zuri Plus',
      statusLine: 'Zuri Plus · renews 10 Jan 2027',
      manageLabel: 'Manage',
      manageTarget: 'paystack',
      showCancel: true,
      showUpgrade: false,
      priceLabel: null,
      warning: false,
    });
  });

  it('active without can_manage: no Manage', () => {
    expect(planView('web', plans, paid('active', { can_manage: false })).manageLabel).toBeNull();
  });

  it('attention: payment failed warning and Update card', () => {
    expect(planView('web', plans, paid('attention'))).toMatchObject({
      statusLine: 'Payment failed. Update your card to keep Zuri Plus',
      warning: true,
      manageLabel: 'Update card',
    });
  });

  it('cancelled: until line, nothing to manage or cancel', () => {
    expect(planView('web', plans, paid('cancelled'))).toMatchObject({
      statusLine: 'Zuri Plus until 10 Jan 2027',
      manageLabel: null,
      showCancel: false,
      showUpgrade: false,
    });
  });

  it('bought on a phone: shown, managed in that store', () => {
    expect(planView('web', plans, { ...paid('active'), source: 'apple' })).toMatchObject({
      statusLine: 'Zuri Plus · renews 10 Jan 2027 · through the App Store',
      manageLabel: null,
      showCancel: false,
    });
  });
});

const storePlans: BillingPlans = { ...plans, iap: { available: true, ios_product_id: 'zuri_plus_monthly', android_product_id: 'zuri_plus_monthly' } };

describe.each(['ios', 'android'])('planView on %s (App Store / Google Play)', (platform) => {
  const store = platform === 'ios' ? 'apple' : 'google';
  const other = platform === 'ios' ? 'google' : 'apple';

  it('free: buy button with the store price, terms and restore', () => {
    expect(planView(platform, storePlans, free, false, '₦1,500.00')).toMatchObject({
      showUpgrade: true,
      priceLabel: '₦1,500.00 / month',
      showStoreTerms: true,
      showRestore: true,
      showTestTag: false,
    });
  });

  it('never offers Paystack: no buy button until the store product loads or when in-app buying is off', () => {
    expect(planView(platform, storePlans, free, false, null)).toMatchObject({ showUpgrade: false, priceLabel: null, showRestore: true });
    expect(planView(platform, plans, free, false, '₦1,500.00')).toMatchObject({ showUpgrade: false, priceLabel: null, showRestore: false });
  });

  it('bought here: renews line and the store’s Manage page, no Cancel button', () => {
    expect(planView(platform, storePlans, { ...paid('active'), source: store })).toMatchObject({
      statusLine: 'Zuri Plus · renews 10 Jan 2027',
      manageLabel: 'Manage subscription',
      manageTarget: 'store',
      showCancel: false,
    });
  });

  it('store payment failed: warning and Update payment', () => {
    expect(planView(platform, storePlans, { ...paid('attention'), source: store })).toMatchObject({
      warning: true,
      manageLabel: 'Update payment',
      manageTarget: 'store',
    });
  });

  it('bought in the other store: shown without a manage link', () => {
    expect(planView(platform, storePlans, { ...paid('active'), source: other })).toMatchObject({ manageLabel: null, showUpgrade: false });
  });

  it('paid on the website: shown, with no links to the website', () => {
    expect(planView(platform, storePlans, { ...paid('active'), source: 'paystack' })).toMatchObject({
      statusLine: 'Zuri Plus · renews 10 Jan 2027',
      manageLabel: null,
      manageTarget: null,
      showCancel: false,
      showTestTag: false,
    });
  });

  it('university seat: provided by the university, nothing to buy or manage', () => {
    expect(planView(platform, storePlans, { plan: 'paid', subscription: null, source: 'institution', institution_name: 'University of Lagos' })).toMatchObject({
      statusLine: 'Zuri Plus · provided by University of Lagos',
      showUpgrade: false,
      manageLabel: null,
      showRestore: false,
    });
  });

  it('university seat while also paying the store: warns and links to the store page', () => {
    expect(planView(platform, storePlans, { plan: 'paid', subscription: null, source: 'institution', double_paying: true })).toMatchObject({
      warning: true,
      manageLabel: 'Manage subscription',
      manageTarget: 'store',
    });
  });
});

describe('pollForPlus', () => {
  const noWait = jest.fn(() => Promise.resolve());
  beforeEach(() => noWait.mockClear());

  it('stops as soon as the server says paid', async () => {
    const read = jest.fn().mockResolvedValueOnce(free).mockResolvedValueOnce(free).mockResolvedValueOnce(paid('active'));
    const r = await pollForPlus({ read, wait: noWait });
    expect(r.paid).toBe(true);
    expect(r.state?.plan).toBe('paid');
    expect(read).toHaveBeenCalledTimes(3);
    expect(noWait).toHaveBeenCalledTimes(2);
    expect(noWait).toHaveBeenCalledWith(5000);
  });

  it('reads at most 6 times, 5 s apart, then reports still free', async () => {
    const read = jest.fn().mockResolvedValue(free);
    const r = await pollForPlus({ read, wait: noWait });
    expect(r).toEqual({ paid: false, state: free });
    expect(read).toHaveBeenCalledTimes(6);
    expect(noWait).toHaveBeenCalledTimes(5);
  });

  it('a failed read counts as not yet', async () => {
    const read = jest.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(paid('active'));
    const r = await pollForPlus({ read, wait: noWait });
    expect(r.paid).toBe(true);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('stops when cancelled', async () => {
    const read = jest.fn().mockResolvedValue(free);
    let n = 0;
    await pollForPlus({ read, wait: noWait, cancelled: () => n++ >= 2 });
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('waits 5 s between real reads', async () => {
    jest.useFakeTimers();
    const read = jest.fn().mockResolvedValue(free);
    const done = pollForPlus({ read, tries: 2 });
    await Promise.resolve();
    expect(read).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(4999);
    expect(read).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(read).toHaveBeenCalledTimes(2);
    await done;
    jest.useRealTimers();
  });
});

describe('billingErrorAction', () => {
  const err = (code: string, status: number) => new (ApiError as any)('server', 'raw server text', { status, code });

  it('maps each error code', () => {
    expect(billingErrorAction(err('already_subscribed', 409))).toEqual({ action: 'reread' });
    expect(billingErrorAction(err('no_subscription', 404))).toEqual({ action: 'reread' });
    expect(billingErrorAction(err('billing_not_configured', 503))).toEqual({ action: 'hide-upgrade' });
    expect(billingErrorAction(err('email_required', 422))).toEqual({ action: 'message', message: 'Add an email address to your account to upgrade.' });
    expect(billingErrorAction(err('payment_provider_error', 502))).toEqual({
      action: 'message',
      message: 'Couldn’t reach the payment service. Try again in a moment.',
    });
  });

  it('falls back to the error message', () => {
    expect(billingErrorAction(new Error('No connection.'))).toEqual({ action: 'message', message: 'No connection.' });
  });
});

describe('usage and cancel copy', () => {
  it('shows a percentage and reset date only', () => {
    expect(usageView({ plan: 'free', used_percent: 42, state: 'ok', resets_at: UNTIL })).toEqual({
      percent: 42,
      line: '42% used · resets 10 Jan 2027',
      warning: false,
    });
    expect(usageView({ plan: 'free', used_percent: 130, state: 'used', resets_at: UNTIL })).toMatchObject({
      percent: 100,
      line: 'You’ve used this month’s AI. It resets on 10 Jan 2027.',
      warning: true,
    });
  });

  it('confirm line names the date Plus lasts until', () => {
    expect(cancelMessage(paid('active'))).toBe('You’ll keep it until 10 Jan 2027.');
  });
});

describe('free trial', () => {
  const trial: SubscriptionState = { ...paid('non-renewing', { renews: false, can_manage: false }), source: 'trial' };

  it('says when it ends and still offers Plus', () => {
    const store = planView('ios', { ...plans, iap: { available: true } }, trial, false, '₦1,500');
    expect(store.statusLine).toBe('Free trial until 10 Jan 2027. You won’t be charged.');
    expect(store.showUpgrade).toBe(true);
    expect(store.manageLabel).toBeNull();
    expect(planView('web', plans, trial).showUpgrade).toBe(true);
  });

  it('shows no buy button on a phone whose store is not set up', () => {
    expect(planView('android', plans, trial).showUpgrade).toBe(false);
  });
});
