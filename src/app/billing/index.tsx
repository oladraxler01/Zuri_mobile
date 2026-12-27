import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Statement, TextLink } from '@/components/layers';
import { useBilling } from '@/hooks/use-billing';
import { ApiError } from '@/services/api-client';
import { cancelMessage } from '@/services/billing-api';
import { BottomSheet, Button, Text } from '@/theme';

/** Your plan: what you're on, and one way forward. Buying and usage are their own layers. */
export default function PlanScreen() {
  const b = useBilling();
  const { view, sub, busy } = b;
  const [asking, setAsking] = useState(false);
  const leave = () => leaveLayer('/(tabs)/you');

  if (!sub) {
    if (b.loading) {
      return (
        <Layer leave="back" onLeave={leave}>
          <Text color="text-muted">Loading your plan…</Text>
        </Layer>
      );
    }
    const offline = b.loadError instanceof ApiError && b.loadError.kind === 'network';
    return (
      <Layer focus leave="back" onLeave={leave} footer={<Button label="Try again" onPress={b.load} block />}>
        <Mark icon={offline ? 'cloud-offline-outline' : 'alert-outline'} tone="problem" />
        <Statement>{offline ? 'You’re offline' : 'That didn’t load'}</Statement>
        {offline && <Text color="text-muted">Connect to the internet to see your plan.</Text>}
      </Layer>
    );
  }

  const noOffer = !view.showUpgrade;
  return (
    <>
      <Layer
        focus
        leave="back"
        onLeave={leave}
        label="You’re on"
        onRefresh={b.load}
        footer={
          <>
            {view.showUpgrade && <Button label="See Zuri Plus" onPress={() => router.push('/billing/plus' as Href)} block />}
            {view.manageLabel && <Button variant={view.warning ? 'primary' : 'secondary'} label={view.manageLabel} loading={busy === 'manage'} disabled={!!busy} onPress={b.manage} block />}
            {b.meter && <TextLink center label="How much have I used?" onPress={() => router.push('/billing/usage' as Href)} />}
          </>
        }
      >
        <Statement>{view.planName}</Statement>
        <Text color={view.warning ? 'warning' : 'text-muted'}>{view.statusLine ?? 'A set amount of AI every month.'}</Text>
        {!!b.message && (
          <Text color="danger" accessibilityLiveRegion="polite">
            {b.message}
          </Text>
        )}
        {noOffer && sub.source !== 'institution' && <TextLink label="My school pays for Zuri" onPress={() => router.push('/billing/school-email' as Href)} />}
        {noOffer && view.showRestore && <TextLink label={busy === 'restore' ? 'Looking…' : 'Restore purchases'} onPress={b.restore} />}
        {view.showCancel && <TextLink tone="text-muted" label="Cancel Plus" onPress={() => setAsking(true)} />}
      </Layer>
      <BottomSheet
        visible={asking}
        onDismiss={() => setAsking(false)}
        title="Cancel Zuri Plus?"
        primary={{
          label: 'Cancel Plus',
          variant: 'danger',
          onPress: () => {
            setAsking(false);
            b.cancel();
          },
        }}
        secondary={{ label: 'Keep it', onPress: () => setAsking(false) }}
      >
        <Text>{cancelMessage(sub)}</Text>
      </BottomSheet>
    </>
  );
}
