import React from 'react';
import { Layer, OneNumber, TextLink } from '@/components/layers';
import { useBilling } from '@/hooks/use-billing';
import { Text } from '@/theme';

/** One number: how much of this month's AI is left. */
export default function UsageScreen() {
  const { meter, loading, load } = useBilling();
  return (
    <Layer focus leave="back" leaveTo="/billing">
      {meter ? (
        <>
          <OneNumber value={`${100 - meter.percent}%`} label="of this month’s AI left" />
          <Text color={meter.warning ? 'warning' : 'text-muted'}>{meter.line}</Text>
        </>
      ) : loading ? (
        <Text color="text-muted">Loading…</Text>
      ) : (
        <>
          <Text>That didn’t load.</Text>
          <TextLink label="Try again" onPress={load} />
        </>
      )}
    </Layer>
  );
}
