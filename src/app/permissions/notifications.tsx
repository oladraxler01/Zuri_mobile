import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Layer, leaveLayer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { noteOffered } from '@/services/notification-offer';
import { getNotificationPermission, requestNotificationPermission, type NotificationPermission } from '@/services/notifications';
import { Button, makeStyles, Text, useTheme } from '@/theme';

/** What notifications do for the student, then the phone's own question. When it shows: services/notification-offer. */
export default function NotificationPermissionScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const { state, updatePreferences } = useAcademic();
  const [perm, setPerm] = useState<NotificationPermission | null>(null);
  const [asking, setAsking] = useState(false);
  const lead = state.preferences.reminderLeadMinutes;

  const left = useRef(false);
  const finish = () => {
    if (left.current) return;
    left.current = true;
    if (next) router.replace(next as Href);
    else leaveLayer('/(tabs)');
  };
  const turnedOn = () => {
    updatePreferences({ lectureReminders: true, studyReminders: true });
    finish();
  };

  useEffect(() => {
    getNotificationPermission().then((p) => {
      // Already allowed (or not available on this platform): nothing to ask.
      if (p === 'granted' || p === 'unsupported') return finish();
      setPerm(p);
      noteOffered();
    });
  }, []);

  // Back from the phone's settings with notifications on.
  const denied = perm === 'denied';
  const done = useRef(turnedOn);
  useEffect(() => {
    done.current = turnedOn;
  });
  useEffect(() => {
    if (!denied) return;
    const sub = AppState.addEventListener('change', async (s) => {
      if (s === 'active' && (await getNotificationPermission()) === 'granted') done.current();
    });
    return () => sub.remove();
  }, [denied]);

  const allow = async () => {
    if (asking) return;
    setAsking(true);
    // Whatever they answer is the answer: no second question.
    if ((await requestNotificationPermission()) === 'granted') turnedOn();
    else finish();
  };

  if (perm === null) return <Layer />;
  return (
    <Layer
      footer={
        <>
          {denied ? (
            Platform.OS !== 'web' && <Button label="Open phone settings" onPress={() => Linking.openSettings()} block />
          ) : (
            <Button label="Turn on notifications" onPress={allow} loading={asking} block />
          )}
          <TextLink center tone="text-muted" label="Not now" onPress={finish} />
        </>
      }
    >
      <Sample code={state.timetable[0]?.courseCode ?? state.courses[0]?.code ?? 'CSC 201'} venue={state.timetable[0]?.venue} lead={lead} />
      <Statement>Let Zuri keep track for you</Statement>
      <Rows>
        <Row icon="alarm-outline" title="Get to class on time" hint={`${lead} minutes before, and when it starts`} />
        <Row icon="document-text-outline" title="Hand work in on time" hint="The day before a deadline, test or exam, and again a few hours before" />
        <Row icon="sparkles-outline" title="Know when your notes are ready" hint="As soon as Zuri has written up your lecture" />
        <Row icon="book-outline" title="Know what to read today" hint="From your study plan, at the hour you choose" />
      </Rows>
      <Text variant="footnote" color="text-muted">
        {denied ? 'Notifications are off for Zuri on this phone. In settings, open Notifications and turn them on.' : 'Pick which ones you get, or turn them off, any time in Settings.'}
      </Text>
    </Layer>
  );
}

/** What one looks like, with their own class on it. */
function Sample({ code, venue, lead }: { code: string; venue?: string; lead: number }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const title = `${code} starts in ${lead} min`;
  const where = [venue, 'Tap to get ready to record'].filter(Boolean).join(' · ');
  return (
    <View style={styles.sample} accessible accessibilityLabel={`Example of a notification: ${title}. ${where}`}>
      <View style={styles.bell}>
        <Ionicons name="notifications" size={size['icon-md']} color={colors['on-tint']} />
      </View>
      <View style={styles.words}>
        <Text variant="footnote" color="text-muted">
          Zuri · now
        </Text>
        <Text>{title}</Text>
        <Text variant="footnote" color="text-muted">
          {where}
        </Text>
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  sample: {
    flexDirection: 'row',
    gap: t.space[3],
    padding: t.space[4],
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors['surface-raised'],
  },
  bell: { width: 40, height: 40, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors.tint },
  words: { flex: 1, minWidth: 0 },
}));
