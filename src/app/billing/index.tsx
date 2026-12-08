import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, Card, Chip, Skeleton, StateView, Text, makeStyles, useTheme } from '@/theme';
import { ScreenShell } from '@/components/dashboard';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { ApiError } from '@/services/api-client';
import {
  BILLING_RETURN_URL,
  billingErrorAction,
  cancelMessage,
  cancelSubscription,
  getAIUsage,
  getManageLink,
  getPlans,
  getSubscription,
  planView,
  pollForPlus,
  startCheckout,
  usageView,
  type AIUsage,
  type BillingPlans,
  type SubscriptionState,
} from '@/services/billing-api';

type Busy = null | 'upgrade' | 'checking' | 'manage' | 'cancel';

/**
 * You → Your plan: Free or Zuri Plus, and this month's AI use.
 * Android and web: upgrade, manage card and cancel (Paystack, in the system browser).
 * iOS: plan name and the usage meter only (no price, upgrade or manage links).
 */
export default function PlanScreen() {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const [plans, setPlans] = useState<BillingPlans | null>(null);
  const [sub, setSub] = useState<SubscriptionState | null>(null);
  const [usage, setUsage] = useState<AIUsage | null>(null);
  const [loadError, setLoadError] = useState<ApiError | Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [upgradeOff, setUpgradeOff] = useState(false);
  const [busy, setBusy] = useState<Busy>(null);
  const [message, setMessage] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [askCancel, setAskCancel] = useState(false);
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

  const upgrade = async () => {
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
    setAskCancel(false);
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

  const view = planView(Platform.OS, plans, sub, upgradeOff);
  const meter = usage ? usageView(usage) : null;

  return (
    <ScreenShell back eyebrow="ACCOUNT" title="Your plan" edges={['top', 'bottom']}>
      {loading && !sub ? (
        <View style={styles.stack} accessibilityLabel="Loading your plan">
          <Skeleton height={120} rounded="lg" />
          <Skeleton height={96} rounded="lg" />
        </View>
      ) : loadError && !sub ? (
        <StateView
          kind={loadError instanceof ApiError && loadError.kind === 'network' ? 'offline' : 'error'}
          title={loadError instanceof ApiError && loadError.kind === 'network' ? 'You’re offline' : 'Couldn’t load your plan'}
          body={
            loadError instanceof ApiError && loadError.kind === 'network'
              ? 'Connect to the internet to see your plan.'
              : 'Try again in a moment.'
          }
          actionLabel="Try again"
          onAction={load}
        />
      ) : (
        <View style={styles.stack}>
          <Card eyebrow="YOUR PLAN">
            <View style={styles.nameRow}>
              <Text variant="title-2" style={styles.flex}>
                {view.planName}
              </Text>
              {view.showTestTag ? <Chip label="Test payments" icon="flask-outline" /> : null}
            </View>

            {view.statusLine ? (
              view.warning ? (
                <View style={styles.warningRow} accessible accessibilityLabel={view.statusLine}>
                  <Ionicons name="alert-circle" size={size['icon-md']} color={colors.warning} />
                  <Text variant="callout" color="warning" style={styles.flex}>
                    {view.statusLine}
                  </Text>
                </View>
              ) : (
                <Text variant="callout" color="text-muted">
                  {view.statusLine}
                </Text>
              )
            ) : null}

            {view.manageLabel || view.showCancel ? (
              <View style={styles.actions}>
                {view.manageLabel ? (
                  <Button
                    label={view.manageLabel}
                    variant={view.warning ? 'primary' : 'secondary'}
                    icon={view.warning ? 'card-outline' : undefined}
                    onPress={manage}
                    loading={busy === 'manage'}
                    disabled={!!busy && busy !== 'manage'}
                    block
                  />
                ) : null}
                {view.showCancel ? (
                  <Button
                    label="Cancel Zuri Plus"
                    variant="text"
                    onPress={() => setAskCancel(true)}
                    loading={busy === 'cancel'}
                    disabled={!!busy && busy !== 'cancel'}
                    block
                  />
                ) : null}
              </View>
            ) : null}
          </Card>

          {view.showUpgrade ? (
            <Card eyebrow="ZURI PLUS" title="More AI each month" body="More room to ask Zuri and get class debriefs, every month.">
              {view.priceLabel ? <Text variant="headline">{view.priceLabel}</Text> : null}
              <Button
                label={busy === 'checking' ? 'Checking your payment…' : 'Upgrade to Zuri Plus'}
                onPress={upgrade}
                loading={busy === 'upgrade' || busy === 'checking'}
                disabled={!!busy}
                block
                style={styles.upgradeButton}
              />
              {confirming ? (
                <View style={styles.stackTight}>
                  <Text variant="footnote" color="text-muted">
                    We’re confirming your payment… This can take a minute.
                  </Text>
                  <Button label="Check again" variant="text" size="sm" onPress={checkAgain} disabled={!!busy} />
                </View>
              ) : null}
            </Card>
          ) : null}

          {meter ? (
            <Card eyebrow="AI THIS MONTH">
              <View
                style={styles.track}
                accessibilityRole="progressbar"
                accessibilityLabel="AI used this month"
                accessibilityValue={{ min: 0, max: 100, now: meter.percent, text: `${meter.percent}%` }}
              >
                <View
                  style={[
                    styles.fill,
                    { width: `${meter.percent}%`, backgroundColor: meter.warning ? colors.warning : colors.primary },
                  ]}
                />
              </View>
              {meter.warning ? (
                <View style={styles.warningRow}>
                  <Ionicons name="alert-circle" size={size['icon-sm']} color={colors.warning} />
                  <Text variant="footnote" color="warning" style={styles.flex}>
                    {meter.line}
                  </Text>
                </View>
              ) : (
                <Text variant="footnote" color="text-muted">
                  {meter.line}
                </Text>
              )}
            </Card>
          ) : null}

          {message ? (
            <View style={styles.warningRow} accessibilityLiveRegion="polite">
              <Ionicons name="close-circle" size={size['icon-sm']} color={colors.danger} />
              <Text variant="footnote" color="danger" style={styles.flex}>
                {message}
              </Text>
            </View>
          ) : null}
        </View>
      )}

      <ConfirmSheet
        visible={askCancel}
        title="Cancel Zuri Plus?"
        message={cancelMessage(sub)}
        confirmLabel="Cancel Zuri Plus"
        cancelLabel="Keep Zuri Plus"
        destructive
        onConfirm={cancel}
        onCancel={() => setAskCancel(false)}
      />
    </ScreenShell>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space[4] },
  stackTight: { gap: t.space[1], marginTop: t.space[2] },
  flex: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  warningRow: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[2] },
  actions: { gap: t.space[2], marginTop: t.space[2] },
  upgradeButton: { marginTop: t.space[2] },
  track: { height: t.space[2], borderRadius: t.radius.full, backgroundColor: t.colors['surface-sunken'], overflow: 'hidden' },
  fill: { height: '100%', borderRadius: t.radius.full },
}));
