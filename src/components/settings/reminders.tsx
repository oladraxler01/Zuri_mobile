import React, { useEffect, useState } from 'react';
import { Linking, Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import Constants from 'expo-constants';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { PickSheet } from '@/components/ui/pick-sheet';
import { SwitchRow } from '@/components/ui/switch-row';
import { useAcademic } from '@/context/academic-context';
import { useSession } from '@/context/session-context';
import { getPreferences, savePreferences, type NotificationPrefs } from '@/services/notification-api';
import { getNotificationPermission, requestNotificationPermission, type NotificationPermission } from '@/services/notifications';
import { Button, Text } from '@/theme';

const OFF = 0;
const clock = (h: number) => (h === 12 ? '12 PM' : h < 12 ? `${h} AM` : `${h - 12} PM`);

export function Reminders() {
  const { state, updatePreferences } = useAcademic();
  const p = state.preferences;
  const [perm, setPerm] = useState<NotificationPermission | null>(null);
  const [sheet, setSheet] = useSheet<'class' | 'study'>();
  useEffect(() => {
    getNotificationPermission().then(setPerm);
  }, []);
  const studyOn = p.studyReminders !== false;
  const studyHour = p.studyReminderHour ?? 19;
  const footer =
    perm === 'undetermined' ? (
      <Button label="Allow notifications" onPress={async () => setPerm(await requestNotificationPermission())} block />
    ) : perm === 'denied' && Platform.OS !== 'web' ? (
      <Button label="Turn on in phone settings" onPress={() => Linking.openSettings()} block />
    ) : undefined;

  return (
    <>
      <Layer leave="back" leaveTo="/settings" title="Reminders" footer={footer}>
        {footer && <Text color="text-muted">Your phone isn’t showing Zuri’s reminders yet.</Text>}
        {perm === 'unsupported' && <Text color="text-muted">Reminders show on your phone, not in the browser.</Text>}
        <Rows>
          <Row icon="calendar-outline" title="Before class" hint={p.lectureReminders ? `${p.reminderLeadMinutes} minutes` : 'Off'} onPress={() => setSheet('class')} />
          <SwitchRow
            icon="document-text-outline"
            title="Deadlines and exams"
            hint="The day before, and again a few hours before"
            value={p.assignmentAlerts || p.examCountdown}
            onChange={(v) => updatePreferences({ assignmentAlerts: v, examCountdown: v })}
          />
          <Row icon="book-outline" title="Study time" hint={studyOn ? clock(studyHour) : 'Off'} onPress={() => setSheet('study')} />
        </Rows>
        <TextLink label="More reminders" onPress={() => router.push('/settings/check-ins' as Href)} />
      </Layer>
      <PickSheet
        visible={sheet === 'class'}
        title="Remind me"
        options={[...[10, 15, 30, 45].map((m) => ({ key: m, label: `${m} minutes before` })), { key: OFF, label: 'Off' }]}
        value={p.lectureReminders ? p.reminderLeadMinutes : OFF}
        onPick={(m) => updatePreferences(m === OFF ? { lectureReminders: false } : { lectureReminders: true, reminderLeadMinutes: m })}
        onDismiss={() => setSheet(null)}
      />
      <PickSheet
        visible={sheet === 'study'}
        title="Study time"
        options={[...[7, 12, 16, 18, 19, 20, 21].map((h) => ({ key: h, label: clock(h) })), { key: OFF, label: 'Off' }]}
        value={studyOn ? studyHour : OFF}
        onPick={(h) => updatePreferences(h === OFF ? { studyReminders: false } : { studyReminders: true, studyReminderHour: h })}
        onDismiss={() => setSheet(null)}
      />
    </>
  );
}

const LEVELS = [
  { key: 'full', label: 'Up to 4 a day' },
  { key: 'light', label: 'Up to 2 a day' },
  { key: 'off', label: 'Off' },
] as const;

/** Zuri's own messages, and where to look when a phone holds reminders back. */
export function CheckIns() {
  const { state, updatePreferences } = useAcademic();
  const { user } = useSession();
  const p = state.preferences;
  const level = p.companionLevel ?? 'full';
  const [picking, setPicking] = useState(false);
  return (
    <>
      <Layer leave="back" leaveTo="/settings/notifications" title="More reminders">
        <Rows>
          <Row icon="sparkles-outline" title="Messages from Zuri" hint={`${LEVELS.find((l) => l.key === level)!.label}${level === 'off' ? '' : ', never at night'}`} onPress={() => setPicking(true)} />
          {level !== 'off' && (
            <SwitchRow icon="help-circle-outline" title="Ask if my class is holding" value={p.classCheckIns !== false} onChange={(v) => updatePreferences({ classCheckIns: v })} />
          )}
          <Row icon="home-outline" title="Is school in session?" onPress={() => router.push('/companion/school' as Href)} />
          {!!user && <Row icon="mail-outline" title="Email and account alerts" onPress={() => router.push('/settings/alerts' as Href)} />}
          {Platform.OS === 'android' && <Row icon="alarm-outline" title="Reminders come late?" onPress={() => router.push('/settings/on-time' as Href)} />}
        </Rows>
      </Layer>
      <PickSheet
        visible={picking}
        title="Messages from Zuri"
        note="Your day ahead, a question or a fact, and your week."
        options={[...LEVELS]}
        value={level}
        onPick={(v) => updatePreferences({ companionLevel: v })}
        onDismiss={() => setPicking(false)}
      />
    </>
  );
}

const ALERTS: { key: keyof NotificationPrefs; title: string }[] = [
  { key: 'push_enabled', title: 'Phone notifications' },
  { key: 'email_enabled', title: 'Email' },
  { key: 'notify_on_material_processed', title: 'A file is ready' },
  { key: 'notify_on_study_reminder', title: 'Study reminders' },
  { key: 'notify_on_quiz_completion', title: 'Quiz results' },
  { key: 'notify_on_streak_achievement', title: 'Streaks' },
  { key: 'notify_on_goal_completion', title: 'Goals' },
];

/** What the Zuri account sends (GET/PUT /notifications/preferences), as opposed to this phone. */
export function AccountAlerts() {
  const { user } = useSession();
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!user) return;
    getPreferences()
      .then(setPrefs)
      .catch((e) => setError(e instanceof Error ? e.message : 'That didn’t load.'));
  }, [user]);

  const set = (key: keyof NotificationPrefs, value: boolean) => {
    const before = prefs!;
    setPrefs({ ...before, [key]: value });
    setError('');
    savePreferences({ [key]: value }).catch((e) => {
      setPrefs(before);
      setError(e instanceof Error ? e.message : 'That didn’t save. Try again.');
    });
  };

  return (
    <Layer leave="back" leaveTo="/settings/check-ins" title="Email and account alerts">
      {!!error && (
        <Text color="danger" accessibilityLiveRegion="polite">
          {error}
        </Text>
      )}
      {!prefs && !error && <Text color="text-muted">Loading…</Text>}
      {prefs && (
        <Rows>
          {ALERTS.map((a) => (
            <SwitchRow key={a.key} title={a.title} value={!!prefs[a.key]} onChange={(v) => set(a.key, v)} />
          ))}
        </Rows>
      )}
    </Layer>
  );
}

/**
 * Android can delay or block reminders: exact alarms are off by default on newer phones,
 * and Tecno, Infinix, Samsung and others stop background apps to save battery.
 * These open the right settings page (falling back to Zuri's app settings).
 */
export function OnTime() {
  const pkg = Constants.expoConfig?.android?.package ?? 'com.zurilearn.app';
  const open = (action: string, extras?: { key: string; value: string }[]) => Linking.sendIntent(action, extras).catch(() => Linking.openSettings());
  return (
    <Layer leave="back" leaveTo="/settings/check-ins" title="Reminders come late?">
      <Text color="text-muted">Some phones hold apps back to save battery. These three settings fix it.</Text>
      <Rows>
        <Row icon="alarm-outline" title="Allow alarms and reminders" onPress={() => open('android.settings.REQUEST_SCHEDULE_EXACT_ALARM')} />
        <Row
          icon="battery-charging-outline"
          title="Let Zuri run in the background"
          hint="Find Zuri, then choose “Don’t optimise”"
          onPress={() => open('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS')}
        />
        <Row
          icon="volume-high-outline"
          title="Sound and vibration"
          onPress={() => open('android.settings.APP_NOTIFICATION_SETTINGS', [{ key: 'android.provider.extra.APP_PACKAGE', value: pkg }])}
        />
      </Rows>
    </Layer>
  );
}
