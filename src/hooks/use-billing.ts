import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useFocusEffect } from 'expo-router';
import { ApiError } from '@/services/api-client';
import {
  BILLING_RETURN_URL,
  billingErrorAction,
  cancelSubscription,
  getAIUsage,
  getManageLink,
  getPlans,
  getSubscription,
  planView,
  pollForPlus,
  startCheckout,
  storeProductId,
  usageView,
  type AIUsage,
  type BillingPlans,
  type SubscriptionState,
} from '@/services/billing-api';
import {
  buyStoreSubscription,
  loadStoreProduct,
  openStoreSubscriptions,
  restoreStorePurchases,
  storePlatform,
  type StoreProduct,
} from '@/services/store-billing';

type Busy = null | 'upgrade' | 'checking' | 'manage' | 'cancel' | 'restore';

/**
 * The student's plan, buying, restoring, managing and cancelling it, and this month's AI use.
 * iPhone and Android: through the App Store / Google Play. Web: Paystack, in the browser.
 * University seats: nothing to buy.
 */
export function useBilling() {
  const [plans, setPlans] = useState<BillingPlans | null>(null);
  const [sub, setSub] = useState<SubscriptionState | null>(null);
  const [usage, setUsage] = useState<AIUsage | null>(null);
  const [loadError, setLoadError] = useState<ApiError | Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [upgradeOff, setUpgradeOff] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [storeProduct, setStoreProduct] = useState<StoreProduct | null>(null);
  const phone = storePlatform();
  const productId = storeProductId(Platform.OS, plans);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const refreshUsage = useCallback(async () => {
    try {
      const u = await getAIUsage();
      if (mounted.current) setUsage(u);
    } catch {
      // keep the last meter
    }
  }, []);

  const refreshPlan = useCallback(async () => {
    try {
      const s = await getSubscription();
      if (mounted.current) setSub(s);
      return s;
    } catch {
      return null;
    }
  }, []);

  // Reads plan, subscription and AI use together (state is only set after the answers arrive).
  const fetchAll = useCallback(async () => {
    const [p, s, u] = await Promise.allSettled([getPlans(), getSubscription(), getAIUsage()]);
    if (!mounted.current) return;
    if (p.status === 'fulfilled') setPlans(p.value);
    else if (billingErrorAction(p.reason).action === 'hide-upgrade') setUpgradeOff(true);
    if (u.status === 'fulfilled') setUsage(u.value);
    if (s.status === 'fulfilled') setSub(s.value);
    else setLoadError(s.reason instanceof Error ? s.reason : new Error('We couldn’t load your plan.'));
    setLoading(false);
  }, []);

  const load = useCallback(() => {
    setLoading(true);
    setLoadError(null);
    return fetchAll();
  }, [fetchAll]);

  // Phones: the store's own product and price, once the server says in-app buying is on.
  const iapOn = !!plans?.iap?.available;
  useEffect(() => {
    if (!phone || !iapOn) return;
    let live = true;
    loadStoreProduct(productId).then((p) => {
      if (live && mounted.current) setStoreProduct(p);
    });
    return () => {
      live = false;
    };
  }, [phone, iapOn, productId]);

  // On open, and each time the screen comes back to the front (e.g. after billing/done).
  useFocusEffect(
    useCallback(() => {
      fetchAll();
    }, [fetchAll])
  );

  const handleError = async (e: unknown) => {
    const next = billingErrorAction(e);
    if (next.action === 'reread') {
      const s = await refreshPlan();
      if (s?.plan === 'paid') refreshUsage();
    } else if (next.action === 'hide-upgrade') {
      setUpgradeOff(true);
    } else {
      setMessage(next.message);
    }
  };

  const buyInStore = async () => {
    if (busy || !storeProduct) return;
    setMessage('');
    setBusy('upgrade');
    try {
      const result = await buyStoreSubscription(storeProduct);
      if (!mounted.current) return;
      if (result.kind === 'done') {
        setSub(result.state);
        refreshUsage();
      } else if (result.kind === 'pending') {
        setMessage('Your payment is waiting for approval. Zuri Plus turns on as soon as it goes through.');
      } else if (result.kind === 'error') {
        await handleError(result.error);
      }
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const restore = async () => {
    if (busy) return;
    setMessage('');
    setBusy('restore');
    try {
      const s = await restoreStorePurchases(productId);
      if (!mounted.current) return;
      if (s) {
        setSub(s);
        refreshUsage();
      }
      if (!s || s.plan !== 'paid') setMessage('We didn’t find a Zuri Plus subscription on this store account.');
    } catch (e) {
      await handleError(e);
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const upgrade = async () => {
    if (phone) return buyInStore();
    if (busy) return;
    setMessage('');
    setConfirming(false);
    setBusy('upgrade');
    try {
      const checkout = await startCheckout();
      const result = await WebBrowser.openAuthSessionAsync(checkout.authorization_url, BILLING_RETURN_URL);
      if (!mounted.current) return;
      // Back in the app: the server decides whether it's paid.
      setBusy('checking');
      const { paid, state } = await pollForPlus({ cancelled: () => !mounted.current });
      if (!mounted.current) return;
      if (state) setSub(state);
      if (paid) refreshUsage();
      // Closed without paying: nothing to say. Came back from the result page: the webhook may lag.
      else if (result.type === 'success') setConfirming(true);
    } catch (e) {
      await handleError(e);
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const manage = async () => {
    if (busy) return;
    setMessage('');
    setBusy('manage');
    try {
      if (view.manageTarget === 'store') {
        await openStoreSubscriptions(productId);
        if (mounted.current) await refreshPlan();
        return;
      }
      const { link } = await getManageLink();
      await WebBrowser.openAuthSessionAsync(link, BILLING_RETURN_URL);
      if (!mounted.current) return;
      const s = await refreshPlan();
      if (s?.plan !== 'paid') refreshUsage();
    } catch (e) {
      await handleError(e);
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const cancel = async () => {
    setMessage('');
    setBusy('cancel');
    try {
      const s = await cancelSubscription();
      if (mounted.current) setSub(s);
    } catch (e) {
      await handleError(e);
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const checkAgain = async () => {
    if (busy) return;
    setBusy('checking');
    const s = await refreshPlan();
    if (mounted.current) {
      if (s?.plan === 'paid') {
        setConfirming(false);
        refreshUsage();
      }
      setBusy(null);
    }
  };

  const view = planView(Platform.OS, plans, sub, upgradeOff, storeProduct?.displayPrice ?? null);
  const meter = usage ? usageView(usage) : null;

  return { view, meter, sub, loading, loadError, busy, message, confirming, load, upgrade, restore, manage, cancel, checkAgain };
}
