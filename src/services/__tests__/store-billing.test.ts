const calls: string[] = [];
let onPurchase: ((p: unknown) => void) | null = null;
let onError: ((e: unknown) => void) | null = null;

jest.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
jest.mock('expo-iap', () => ({
  initConnection: jest.fn(async () => true),
  fetchProducts: jest.fn(async () => [{ id: 'zuri_plus_monthly', displayPrice: '₦1,500.00', subscriptionOffers: [] }]),
  purchaseUpdatedListener: jest.fn((fn) => {
    onPurchase = fn;
    return { remove: jest.fn() };
  }),
  purchaseErrorListener: jest.fn((fn) => {
    onError = fn;
    return { remove: jest.fn() };
  }),
  requestPurchase: jest.fn(async () => null),
  finishTransaction: jest.fn(async () => {
    calls.push('finish');
  }),
  getAvailablePurchases: jest.fn(async () => [
    { id: 't1', productId: 'zuri_plus_monthly', purchaseToken: 'jws-1', purchaseState: 'purchased' },
    { id: 't2', productId: 'something_else', purchaseToken: 'x', purchaseState: 'purchased' },
  ]),
  deepLinkToSubscriptions: jest.fn(async () => undefined),
}));
jest.mock('@/services/billing-api', () => ({
  verifyStorePurchase: jest.fn(async () => {
    calls.push('verify');
    return { plan: 'paid', subscription: null, source: 'apple' };
  }),
}));

import * as iap from 'expo-iap';
import { verifyStorePurchase } from '@/services/billing-api';
import { buyStoreSubscription, loadStoreProduct, purchaseProof, restoreStorePurchases } from '@/services/store-billing';

const tick = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  calls.length = 0;
  jest.clearAllMocks();
});

describe('store billing', () => {
  it('loads the subscription with the store’s own price', async () => {
    expect(await loadStoreProduct('zuri_plus_monthly')).toEqual({ id: 'zuri_plus_monthly', displayPrice: '₦1,500.00', offerToken: undefined });
    expect(iap.fetchProducts).toHaveBeenCalledWith({ skus: ['zuri_plus_monthly'], type: 'subs' });
  });

  it('sends the iOS signed transaction to the server as the proof', () => {
    expect(purchaseProof({ id: 't1', productId: 'zuri_plus_monthly', purchaseToken: 'jws-1', transactionId: 't1' } as never, 'ios')).toEqual({
      platform: 'ios',
      product_id: 'zuri_plus_monthly',
      purchase_token: 'jws-1',
      transaction_id: 't1',
    });
  });

  it('buys: the server checks the purchase before the store transaction is finished', async () => {
    const result = buyStoreSubscription({ id: 'zuri_plus_monthly', displayPrice: '₦1,500.00' });
    await tick();
    expect(iap.requestPurchase).toHaveBeenCalledWith(expect.objectContaining({ type: 'subs' }));
    onPurchase!({ id: 't1', productId: 'zuri_plus_monthly', purchaseToken: 'jws-1', purchaseState: 'purchased' });
    expect(await result).toEqual({ kind: 'done', state: { plan: 'paid', subscription: null, source: 'apple' } });
    expect(calls).toEqual(['verify', 'finish']);
  });

  it('does not finish the transaction when the server can’t confirm it', async () => {
    (verifyStorePurchase as jest.Mock).mockRejectedValueOnce(new Error('down'));
    const result = buyStoreSubscription({ id: 'zuri_plus_monthly', displayPrice: '₦1,500.00' });
    await tick();
    onPurchase!({ id: 't1', productId: 'zuri_plus_monthly', purchaseToken: 'jws-1', purchaseState: 'purchased' });
    expect((await result).kind).toBe('error');
    expect(iap.finishTransaction).not.toHaveBeenCalled();
  });

  it('reports a cancelled sheet as cancelled, not an error', async () => {
    const result = buyStoreSubscription({ id: 'zuri_plus_monthly', displayPrice: '₦1,500.00' });
    await tick();
    onError!({ code: 'user-cancelled' });
    expect(await result).toEqual({ kind: 'cancelled' });
  });

  it('restore sends only Zuri Plus purchases to the server', async () => {
    expect(await restoreStorePurchases('zuri_plus_monthly')).toMatchObject({ plan: 'paid' });
    expect(verifyStorePurchase).toHaveBeenCalledTimes(1);
    expect(verifyStorePurchase).toHaveBeenCalledWith(expect.objectContaining({ purchase_token: 'jws-1' }));
  });
});
