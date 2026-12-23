import React, { useCallback, useRef, useState } from 'react';
import { View } from 'react-native';
import { router, useFocusEffect, type Href } from 'expo-router';
import { Button, Card, makeStyles } from '@/theme';
import { useSession } from '@/context/session-context';
import { closePlanMessage, getPlanJourney, type PlanJourney } from '@/services/billing-api';

const REFRESH_MS = 10 * 60 * 1000;

/**
 * Home: one card about the plan (the free trial's countdown, or this month's AI
 * running out). The server picks what to say and when; students whose school pays
 * never get one. Hidden when there is nothing to say or the phone is offline.
 */
export function PlanMessageCard() {
  const styles = useStyles();
  const { user } = useSession();
  const userId = user?.id;
  const [journey, setJourney] = useState<{ userId: string; data: PlanJourney } | null>(null);
  const [closed, setClosed] = useState<string | null>(null);
  const readAt = useRef<{ userId: string; at: number } | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!userId) return;
      const last = readAt.current;
      if (last?.userId === userId && Date.now() - last.at < REFRESH_MS) return;
      let live = true;
      getPlanJourney()
        .then((data) => {
          if (!live) return;
          readAt.current = { userId, at: Date.now() };
          setJourney({ userId, data });
        })
        .catch(() => {}); // offline, or a server without it: the plan is still under You
      return () => {
        live = false;
      };
    }, [userId])
  );

  const data = journey && journey.userId === userId ? journey.data : null;
  const message = data?.message;
  if (!data || !message || message.id === closed) return null;

  const close = () => {
    setClosed(message.id);
    closePlanMessage(message.id).catch(() => {});
  };

  return (
    <Card
      eyebrow="YOUR PLAN"
      title={message.title}
      body={message.body}
      action={
        <View style={styles.actions}>
          {data.can_upgrade ? <Button label="See Zuri Plus" size="sm" variant="tonal" onPress={() => router.push('/billing' as Href)} /> : null}
          <Button label="Not now" size="sm" variant="text" onPress={close} accessibilityLabel={`Not now: ${message.title}`} />
        </View>
      }
    />
  );
}

const useStyles = makeStyles((t) => ({
  actions: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
}));
