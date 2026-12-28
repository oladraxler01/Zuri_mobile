import React, { useEffect, useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Statement, TextLink } from '@/components/layers';
import { useFeed } from '@/context/feed-context';
import { BottomSheet, Button, Text } from '@/theme';

/** One suggestion: what, why, and one thing to do about it. */
export default function RecommendationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, markRead, dismiss, snooze } = useFeed();
  const [later, setLater] = useState(false);
  const item = items.find((i) => i.id === id);
  const r = item?.recommendation;
  const itemId = item?.id;
  const leave = () => leaveLayer('/(tabs)');

  useEffect(() => {
    if (itemId) markRead(itemId);
    // Only when another suggestion opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemId]);

  if (!item || !r) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={<Button label="OK" onPress={leave} block />}>
        <Mark icon="checkmark" />
        <Statement>Nothing to do here</Statement>
        <Text color="text-muted">You’ve done it, or it no longer matters.</Text>
      </Layer>
    );
  }
  const [main, ...others] = r.actions;
  return (
    <>
      <Layer
        focus
        leave="close"
        onLeave={leave}
        footer={
          <>
            {main && <Button label={main.label} onPress={() => router.push(main.href as Href)} block />}
            <TextLink center tone="text-muted" label="Not now" onPress={() => setLater(true)} />
          </>
        }
      >
        <Statement>{item.title}</Statement>
        <Text color="text-muted">{r.why}</Text>
        {others.slice(0, 1).map((a) => (
          <TextLink key={a.label} label={a.label} onPress={() => router.push(a.href as Href)} />
        ))}
      </Layer>
      <BottomSheet
        visible={later}
        onDismiss={() => setLater(false)}
        title="Remind you?"
        primary={{
          label: 'Tomorrow',
          onPress: () => {
            setLater(false);
            snooze(item.id);
            leave();
          },
        }}
        secondary={{
          label: 'Don’t show it again',
          onPress: () => {
            setLater(false);
            dismiss(item.id);
            leave();
          },
        }}
      />
    </>
  );
}
