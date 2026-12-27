import React from 'react';
import { Linking, Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Statement, TextLink } from '@/components/layers';
import { PRIVACY_URL, TERMS_URL } from '@/constants/legal';
import { useBilling } from '@/hooks/use-billing';
import { Button, Text } from '@/theme';

/** The offer, alone on a screen, with its price on the button. */
export default function PlusScreen() {
  const b = useBilling();
  const { view, busy } = b;
  const leave = () => leaveLayer('/billing');

  if (!b.loading && !view.showUpgrade) {
    // Bought just now, or nothing to buy on this device.
    const has = view.planName === 'Zuri Plus';
    return (
      <Layer tone="forest" focus leave="close" onLeave={leave} footer={<Button label="Done" onPress={leave} block />}>
        {has && <Mark icon="checkmark" />}
        <Statement>{has ? 'Zuri Plus is on' : 'Not available here yet'}</Statement>
        <Text color="text-muted">{has ? 'You have more room to ask, every month.' : 'You can keep using the free plan.'}</Text>
      </Layer>
    );
  }
  return (
    <Layer
      tone="forest"
      focus
      leave="close"
      onLeave={leave}
      label="Zuri Plus"
      footer={
        <>
          <Button
            label={busy === 'checking' ? 'Checking your payment…' : view.priceLabel ? `Get Plus, ${view.priceLabel}` : 'Get Plus'}
            onPress={b.upgrade}
            loading={busy === 'upgrade' || busy === 'checking'}
            disabled={!!busy || b.loading}
            block
          />
          <TextLink center label="My school pays for Zuri" onPress={() => router.push('/billing/school-email' as Href)} />
          {view.showStoreTerms && (
            <Text variant="caption" color="text-muted">
              Zuri Plus is a monthly subscription. It renews automatically until you cancel it in your {Platform.OS === 'ios' ? 'App Store' : 'Google Play'} settings, at least 24 hours before the end of the month.{' '}
              <Text variant="caption" color="accent-text" onPress={() => Linking.openURL(TERMS_URL)} accessibilityRole="link">
                Terms of use
              </Text>
              {' · '}
              <Text variant="caption" color="accent-text" onPress={() => Linking.openURL(PRIVACY_URL)} accessibilityRole="link">
                Privacy policy
              </Text>
            </Text>
          )}
        </>
      }
    >
      <Statement>More room to ask</Statement>
      <Text color="text-muted">More questions and class notes, every month.</Text>
      {view.showTestTag && <Text color="accent-text">Test payments: no real money moves.</Text>}
      {b.confirming && (
        <>
          <Text accessibilityLiveRegion="polite">We’re confirming your payment. This can take a minute.</Text>
          <TextLink label="Check again" onPress={b.checkAgain} />
        </>
      )}
      {!!b.message && <Text accessibilityLiveRegion="polite">{b.message}</Text>}
      {view.showRestore && <TextLink tone="text-muted" label={busy === 'restore' ? 'Looking…' : 'Restore purchases'} onPress={b.restore} />}
    </Layer>
  );
}
