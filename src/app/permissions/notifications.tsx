import React, { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Statement, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { getNotificationPermission, requestNotificationPermission, type NotificationPermission } from '@/services/notifications';
import { Button, Text } from '@/theme';
import { SETUP_STEPS } from '@/hooks/use-finish-setup';

/** Reminders: one question, at the end of set-up (?next=) and from Settings when they're off. */
export default function NotificationPermissionScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { state, updatePreferences } = useAcademic();
  const [perm, setPerm] = useState<NotificationPermission | null>(null);
  const finish = () => (next ? router.replace(next as Href) : leaveLayer('/(tabs)'));

  useEffect(() => {
    getNotificationPermission().then((p) => {
      // Already allowed (or not available on this platform): nothing to ask.
      if (p === 'granted' || p === 'unsupported') finish();
      else setPerm(p);
    });
  }, []);

  const allow = async () => {
    const p = await requestNotificationPermission();
    setPerm(p);
    if (p === 'granted') {
      updatePreferences({ lectureReminders: true, studyReminders: true });
      finish();
    }
  };
  const skip = () => {
    updatePreferences({ lectureReminders: false });
    finish();
  };

  if (perm === null) return <Layer />;
  const denied = perm === 'denied';
  return (
    <Layer
      focus
      step={next ? { at: 5, of: SETUP_STEPS } : undefined}
      footer={
        <>
          {!denied && <Button label="Turn on reminders" onPress={allow} block />}
          {denied && Platform.OS !== 'web' && <Button label="Open phone settings" onPress={() => Linking.openSettings()} block />}
          <TextLink center label={denied ? 'Continue without reminders' : 'Not now'} onPress={skip} />
        </>
      }
    >
      <Mark icon="notifications-outline" />
      <Statement>{denied ? 'Reminders are off' : 'Get a nudge before class?'}</Statement>
      <Text variant="title-2" color="text-muted">
        {denied
          ? 'Notifications are turned off for Zuri. Turn them on in your settings to get class reminders.'
          : `${state.preferences.reminderLeadMinutes} minutes before, and the day before a deadline. You can change this in Settings.`}
      </Text>
    </Layer>
  );
}
