import { Platform } from 'react-native';
import type { Purchase } from 'expo-iap';
import { ApiError, currentUser } from '@/services/api-client';
import { verifyStorePurchase, type SubscriptionState } from '@/services/billing-api';

/**
 * Zuri Plus bought inside the app, through Apple (iPhone) or Google Play (Android),
 * with expo-iap (https://openiap.dev/docs/setup/expo).
 *
 * The flow, the same for buying and restoring:
 *   store purchase → POST /billing/iap/verify (the server checks it with Apple / Google
 *   and turns Plus on) → finishTransaction.
 * The transaction is finished when the server accepted it (200), or said it belongs to
 * another Zuri account (409, final). On a server or network error it is left open, so
 * the store delivers it again, or "Restore" picks it up.
 * Each purchase carries the signed-in account's id (appAccountToken / obfuscatedAccountId),
 * so the server can refuse a purchase made for another account.
 *
 * Web never loads the store module.
 */

type IapModule = typeof import('expo-iap');

/** The Android package (for the Google Play subscriptions page). */
const ANDROID_PACKAGE = 'com.zurilearn.app';

let iapModule: IapModule | null | undefined;
function iap(): IapModule | null {
  if (iapModule !== undefined) return iapModule;
  if (Platform.OS !== 'ios' && Platform.OS !== 'android') return (iapModule = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    iapModule = require('expo-iap') as IapModule;
  } catch {
    iapModule = null;
  }
  return iapModule;
}

/** Only the phone apps buy through a store. */
export const storePlatform = (): 'ios' | 'android' | null =>
  Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : null;

let connecting: Promise<boolean> | null = null;
/** Opens the store connection once per app run. False when the store isn't reachable. */
export function connectStore(): Promise<boolean> {
  const m = iap();
  if (!m) return Promise.resolve(false);
  if (!connecting) {
    connecting = Promise.resolve(m.initConnection())
      .then((ok) => ok !== false)
      .catch(() => {
        connecting = null;
        return false;
      });
  }
  return connecting;
}

export interface StoreProduct {
  id: string;
  /** The store's own price text in the student's currency, e.g. "₦1,500.00". */
  displayPrice: string;
  /** Google Play: the base plan's offer token, needed to buy it. */
  offerToken?: string;
}

/** The Zuri Plus subscription as the store sells it, or null when it isn't on sale here. */
export async function loadStoreProduct(productId: string): Promise<StoreProduct | null> {
  const m = iap();
  if (!m || !(await connectStore())) return null;
  try {
    const found = await m.fetchProducts({ skus: [productId], type: 'subs' });
    const list = (Array.isArray(found) ? found : []) as { id: string; displayPrice: string; subscriptionOffers?: { offerTokenAndroid?: string | null }[] | null }[];
    const product = list.find((p) => p.id === productId);
    if (!product) return null;
    const offerToken = product.subscriptionOffers?.find((o) => o.offerTokenAndroid)?.offerTokenAndroid ?? undefined;
    if (Platform.OS === 'android' && !offerToken) return null;
    return { id: product.id, displayPrice: product.displayPrice, offerToken };
  } catch {
    return null;
  }
}

export type StoreBuyResult =
  | { kind: 'done'; state: SubscriptionState }
  | { kind: 'cancelled' }
  | { kind: 'pending' }
  | { kind: 'error'; error: unknown };

/** What the server needs to check a purchase. */
export function purchaseProof(purchase: Purchase, platform: 'ios' | 'android') {
  return {
    platform,
    product_id: purchase.productId,
    purchase_token: purchase.purchaseToken ?? '',
    transaction_id: (purchase as { transactionId?: string | null }).transactionId ?? purchase.id ?? undefined,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The signed-in account, as the stores carry it (Apple only takes a UUID). */
export function accountToken(): string | undefined {
  const id = currentUser()?.id;
  return id && UUID.test(id) ? id.toLowerCase() : undefined;
}

/** Server check first, then tell the store we've delivered it. */
async function verifyAndFinish(purchase: Purchase, platform: 'ios' | 'android'): Promise<SubscriptionState> {
  const m = iap()!;
  try {
    const state = await verifyStorePurchase(purchaseProof(purchase, platform));
    await m.finishTransaction({ purchase, isConsumable: false });
    return state;
  } catch (e) {
    // Final answer: it belongs to another Zuri account. Close it so the store stops re-sending it.
    if (e instanceof ApiError && e.code === 'purchase_owned_by_other_account') {
      await m.finishTransaction({ purchase, isConsumable: false }).catch(() => {});
    }
    throw e;
  }
}

const isCancel = (e: unknown) => {
  const code = String((e as { code?: string } | null)?.code ?? '').toLowerCase();
  return code.includes('cancel');
};

/**
 * Opens the store's own payment sheet for Zuri Plus and waits for the answer.
 * The result comes through the store's listeners, not the request itself.
 */
export async function buyStoreSubscription(product: StoreProduct): Promise<StoreBuyResult> {
  const m = iap();
  const platform = storePlatform();
  if (!m || !platform || !(await connectStore())) return { kind: 'error', error: new Error('The store isn’t available right now.') };

  const account = accountToken();
  return new Promise<StoreBuyResult>((resolve) => {
    let settled = false;
    const subs: { remove: () => void }[] = [];
    const finish = (r: StoreBuyResult) => {
      if (settled) return;
      settled = true;
      subs.forEach((s) => s.remove());
      resolve(r);
    };

    subs.push(
      m.purchaseUpdatedListener(async (purchase) => {
        if (purchase.productId !== product.id) return;
        if (purchase.purchaseState === 'pending') return finish({ kind: 'pending' });
        try {
          finish({ kind: 'done', state: await verifyAndFinish(purchase, platform) });
        } catch (error) {
          finish({ kind: 'error', error });
        }
      })
    );
    subs.push(
      m.purchaseErrorListener((error) => {
        finish(isCancel(error) ? { kind: 'cancelled' } : { kind: 'error', error });
      })
    );

    Promise.resolve(
      m.requestPurchase({
        type: 'subs',
        request: {
          apple: { sku: product.id, appAccountToken: account },
          google: {
            skus: [product.id],
            obfuscatedAccountId: account,
            subscriptionOffers: product.offerToken ? [{ sku: product.id, offerToken: product.offerToken }] : undefined,
          },
        },
      })
    ).catch((error) => {
      // Android: a second tap while the sheet is open; the first purchase still reports back.
      if (String((error as { code?: string })?.code ?? '').includes('in-progress')) return;
      finish(isCancel(error) ? { kind: 'cancelled' } : { kind: 'error', error });
    });
  });
}

/**
 * "Restore purchases": sends every Zuri Plus purchase this Apple / Google account owns
 * to the server again. Returns the last plan the server answered, or null if none.
 */
export async function restoreStorePurchases(productId: string): Promise<SubscriptionState | null> {
  const m = iap();
  const platform = storePlatform();
  if (!m || !platform || !(await connectStore())) throw new Error('The store isn’t available right now.');
  const owned = (await m.getAvailablePurchases()) ?? [];
  let state: SubscriptionState | null = null;
  let lastError: unknown = null;
  for (const purchase of owned) {
    if (purchase.productId !== productId) continue;
    if ((purchase as { isSuspendedAndroid?: boolean | null }).isSuspendedAndroid) continue;
    try {
      state = await verifyAndFinish(purchase, platform);
    } catch (e) {
      lastError = e;
    }
  }
  if (!state && lastError) throw lastError;
  return state;
}

/** The App Store's or Google Play's own "manage subscriptions" page. */
export async function openStoreSubscriptions(productId: string): Promise<void> {
  const m = iap();
  if (!m) return;
  await m.deepLinkToSubscriptions(Platform.OS === 'android' ? { packageNameAndroid: ANDROID_PACKAGE, skuAndroid: productId } : undefined);
}
