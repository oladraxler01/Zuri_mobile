import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { PermissionState } from '@/components/states/state-view';
import { LoadingState } from '@/components/states/loading';
import { useAcademic } from '@/context/academic-context';
import {
  getNotificationPermission,
  requestNotificationPermission,
  type NotificationPermission,
} from '@/services/notifications';
import { makeStyles } from '@/theme';

/**
 * Notification permission step. Shown at the end of student onboarding
 * (?next=/(tabs)) and from Preferences when reminders are off.
 */
export default function NotificationPermissionScreen() {
  const styles = useStyles();
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { state, updatePreferences } = useAcademic();
  const [perm, setPerm] = useState<NotificationPermission | null>(null);

  const finish = () => {
    if (next) router.replace(next as Href);
    else if (router.canGoBack()) router.back();
    else router.replace('/(tabs)' as Href);
  };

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

  const lead = state.preferences.reminderLeadMinutes;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.center}>
        {perm === null ? (
          <LoadingState />
        ) : perm === 'denied' ? (
          <PermissionState
            icon="notifications-off-outline"
            title="Notifications are off"
            message=""
            deniedMessage="Notifications are turned off for this app. Turn them on in your phone’s settings to get class reminders."
            denied
            allowLabel=""
            onAllow={() => {}}
            onSkip={skip}
            skipLabel="Continue without reminders"
          />
        ) : (
          <PermissionState
            icon="notifications-outline"
            title="Stay on time"
            message="Allow notifications and Zuri will tell you, with a sound and vibration, what you need to do and when."
            deniedMessage=""
            denied={false}
            allowLabel="Allow notifications"
            onAllow={allow}
            onSkip={skip}
            points={[
              { icon: 'alarm-outline', text: `Class alerts: ${lead} minutes before each class and when it starts (${state.timetable.length} a week)` },
              { icon: 'book-outline', text: 'Reading time: what your study plan has for today, at 7 PM' },
              { icon: 'calendar-outline', text: 'Deadlines, tests and exams: the day before and a few hours before' },
              { icon: 'document-text-outline', text: 'When your lecture notes are ready' },
              { icon: 'options-outline', text: 'Change the time or switch any of these off in Preferences' },
            ]}
          />
        )}
      </View>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  center: { flex: 1, justifyContent: 'center' },
}));
