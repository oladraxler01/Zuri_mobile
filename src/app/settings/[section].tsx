import React, { useEffect, useState } from 'react';
import { View, Text, Pressable, Switch, Linking, Platform, Share } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { FEATURES } from '@/constants/features';
import { PRIVACY_URL, TERMS_URL } from '@/constants/legal';
import { useAcademic } from '@/context/academic-context';
import { useSession } from '@/context/session-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { useProgress } from '@/context/progress-context';
import { useConversations } from '@/context/conversations-context';
import { useResearch } from '@/context/research-context';
import { ScreenShell, Panel, ListRow, Divider, StatusBadge } from '@/components/dashboard';
import { Chip } from '@/components/ui/chip';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { EmptyState } from '@/components/states/state-view';
import { getNotificationPermission, requestNotificationPermission, type NotificationPermission } from '@/services/notifications';
import { resetAllData } from '@/utils/reset';
import { monitoringEnabled, sendTestError } from '@/services/monitoring';
import { isBackendConfigured } from '@/services/lecture-api';
import { useFlag } from '@/services/feature-flags';
import { UniversityAccountPanel } from '@/components/account/university-panel';
import { getClassmateSettings, saveClassmateSettings, type ClassmateSettings } from '@/services/classmates-api';
import {
  getPreferences as getServerNotificationPrefs,
  savePreferences as saveServerNotificationPrefs,
  type NotificationPrefs,
} from '@/services/notification-api';
import { makeStyles, useAppearance, useTheme } from '@/theme';

const TITLES: Record<string, string> = {
  appearance: 'Appearance',
  study: 'Study preferences',
  notifications: 'Notifications',
  recording: 'Recording',
  ai: 'Zuri assistant',
  university: 'Connected university',
  privacy: 'Privacy & data',
  account: 'Account',
  help: 'Help & support',
};

/** Student settings: /settings/<study|notifications|recording|ai|university|privacy|account|help> */
export default function SettingsScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  return (
    <ScreenShell back eyebrow="SETTINGS" title={TITLES[section] ?? 'Settings'} edges={['top', 'bottom']}>
      {section === 'appearance' && <Appearance />}
      {section === 'study' && <Study />}
      {section === 'notifications' && <Notifications />}
      {section === 'recording' && <Recording />}
      {section === 'ai' && <Assistant />}
      {section === 'university' && <University />}
      {section === 'privacy' && <Privacy />}
      {section === 'account' && <Account />}
      {section === 'help' && <Help />}
      {!TITLES[section] && <EmptyState icon="settings-outline" title="Unknown setting" />}
    </ScreenShell>
  );
}

function Appearance() {
  const styles = useStyles();
  const { preference, setPreference } = useAppearance();
  return (
    <Panel title="Light or dark" subtitle="Dark is easier on the eyes at night.">
      <View style={styles.wrap}>
        {([['system', 'Same as my phone'], ['light', 'Light'], ['dark', 'Dark']] as const).map(([id, label]) => (
          <Chip key={id} label={label} on={preference === id} onPress={() => setPreference(id)} />
        ))}
      </View>
    </Panel>
  );
}

function Toggle({ title, desc, value, onChange }: { title: string; desc?: string; value: boolean; onChange: (v: boolean) => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.toggle}>
      <View style={{ flex: 1 }}>
        <Text style={styles.toggleTitle}>{title}</Text>
        {!!desc && <Text style={styles.toggleDesc}>{desc}</Text>}
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ false: colors.border, true: colors['accent-text'] }} accessibilityLabel={title} />
    </View>
  );
}

function Options<T extends string | number>({ label, options, value, onChange }: { label: string; options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const styles = useStyles();
  return (
    <View style={{ gap: 8, paddingVertical: 10 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.wrap}>
        {options.map((o) => (
          <Chip key={String(o.key)} label={o.label} on={value === o.key} onPress={() => onChange(o.key)} />
        ))}
      </View>
    </View>
  );
}

function Study() {
  const styles = useStyles();
  const { state, updatePreferences } = useAcademic();
  const p = state.preferences;
  return (
    <Panel>
      <Options label="WEEKLY STUDY GOAL" options={[6, 10, 14, 20, 28].map((h) => ({ key: h, label: `${h} h` }))} value={p.weeklyStudyHours} onChange={(v) => updatePreferences({ weeklyStudyHours: v })} />
      <Divider />
      <Options label="STUDY SESSION LENGTH" options={[{ key: 5, label: 'Short · 5' }, { key: 8, label: 'Standard · 8' }, { key: 12, label: 'Long · 12' }]} value={p.sessionSize} onChange={(v) => updatePreferences({ sessionSize: v })} />
      <Divider />
      <Options
        label="PREFERRED STUDY TIME"
        options={[{ key: 'morning', label: 'Morning' }, { key: 'afternoon', label: 'Afternoon' }, { key: 'evening', label: 'Evening' }]}
        value={p.preferredStudyTime}
        onChange={(v) => updatePreferences({ preferredStudyTime: v as 'morning' | 'afternoon' | 'evening' })}
      />
      <Text style={styles.hint}>Your weekly plan spreads study sessions across the days before each deadline within your goal.</Text>
    </Panel>
  );
}

/**
 * Android can delay or block reminders: exact alarms are off by default on newer phones,
 * and Tecno, Infinix, Samsung and others stop background apps to save battery.
 * These open the right settings page (falling back to Zuri's app settings).
 */
function OnTimeOnAndroid() {
  const styles = useStyles();
  const pkg = Constants.expoConfig?.android?.package ?? 'com.zurilearn.app';
  const open = (action: string, extras?: { key: string; value: string }[]) =>
    Linking.sendIntent(action, extras).catch(() => Linking.openSettings());
  return (
    <Panel>
      <Text style={styles.toggleTitle}>Get reminders on time</Text>
      <Text style={[styles.toggleDesc, { marginBottom: 10 }]}>
        Some phones delay reminders or stop Zuri in the background to save battery. These three settings fix that.
      </Text>
      <ListRow
        icon="alarm-outline"
        title="Allow alarms and reminders"
        subtitle="So class alerts arrive at the exact minute"
        onPress={() => open('android.settings.REQUEST_SCHEDULE_EXACT_ALARM')}
      />
      <Divider />
      <ListRow
        icon="battery-charging-outline"
        title="Let Zuri run in the background"
        subtitle="Find Zuri and choose “Don’t optimise” or “No restrictions”"
        onPress={() => open('android.settings.IGNORE_BATTERY_OPTIMIZATION_SETTINGS')}
      />
      <Divider />
      <ListRow
        icon="volume-high-outline"
        title="Sound and vibration for each type"
        subtitle="Class alerts, study time, deadlines"
        onPress={() => open('android.settings.APP_NOTIFICATION_SETTINGS', [{ key: 'android.provider.extra.APP_PACKAGE', value: pkg }])}
      />
    </Panel>
  );
}

function Notifications() {
  const styles = useStyles();
  const { state, updatePreferences } = useAcademic();
  const p = state.preferences;
  const [perm, setPerm] = useState<NotificationPermission | null>(null);
  useEffect(() => {
    getNotificationPermission().then(setPerm);
  }, []);
  return (
    <>
      <Panel>
        <View style={styles.toggle}>
          <Text style={[styles.toggleTitle, { flex: 1 }]}>Permission</Text>
          <StatusBadge
            status={perm === 'granted' ? 'good' : perm === 'denied' ? 'critical' : 'warning'}
            label={perm === 'granted' ? 'Allowed' : perm === 'denied' ? 'Turned off' : perm === 'unsupported' ? 'Not on web' : 'Not asked yet'}
          />
        </View>
        {perm === 'undetermined' && (
          <Pressable style={styles.primarySm} onPress={async () => setPerm(await requestNotificationPermission())}>
            <Text style={styles.primarySmText}>Allow notifications</Text>
          </Pressable>
        )}
        {perm === 'denied' && Platform.OS !== 'web' && (
          <Pressable style={styles.primarySm} onPress={() => Linking.openSettings()}>
            <Text style={styles.primarySmText}>Open phone settings</Text>
          </Pressable>
        )}
      </Panel>
      <Panel>
        <Toggle title="Class reminders" desc="Before each class on your timetable" value={p.lectureReminders} onChange={(v) => updatePreferences({ lectureReminders: v })} />
        {p.lectureReminders && (
          <Options label="REMIND ME" options={[10, 15, 30, 45].map((m) => ({ key: m, label: `${m} min before` }))} value={p.reminderLeadMinutes} onChange={(v) => updatePreferences({ reminderLeadMinutes: v })} />
        )}
        <Divider />
        <Toggle title="Assignment & project deadlines" desc="The day before and 3 hours before" value={p.assignmentAlerts} onChange={(v) => updatePreferences({ assignmentAlerts: v })} />
        <Divider />
        <Toggle title="Tests & exams" desc="The day before and 2 hours before" value={p.examCountdown} onChange={(v) => updatePreferences({ examCountdown: v })} />
        <Divider />
        <Toggle
          title="Reading time"
          desc="A daily reminder of what your study plan has for today"
          value={p.studyReminders !== false}
          onChange={(v) => updatePreferences({ studyReminders: v })}
        />
        {p.studyReminders !== false && (
          <Options
            label="REMIND ME AT"
            options={[7, 12, 16, 18, 19, 20, 21].map((h) => ({ key: h, label: h === 12 ? '12 PM' : h < 12 ? `${h} AM` : `${h - 12} PM` }))}
            value={p.studyReminderHour ?? 19}
            onChange={(v) => updatePreferences({ studyReminderHour: v })}
          />
        )}
      </Panel>
      <Panel title="Zuri checks in" subtitle="Your day ahead, a question or a fact, your streak, and your week. Never at night.">
        <Options
          label="HOW OFTEN"
          options={[{ key: 'full', label: 'Up to 4 a day' }, { key: 'light', label: 'Up to 2 a day' }, { key: 'off', label: 'Off' }]}
          value={p.companionLevel ?? 'full'}
          onChange={(v) => updatePreferences({ companionLevel: v as 'full' | 'light' | 'off' })}
        />
        {p.companionLevel !== 'off' && (
          <>
            <Divider />
            <Toggle
              title="Ask if my class is holding"
              desc="Ten minutes after a class should have started, unless you’re already recording it"
              value={p.classCheckIns !== false}
              onChange={(v) => updatePreferences({ classCheckIns: v })}
            />
          </>
        )}
        <Divider />
        <ListRow icon="calendar-outline" title="Is school in session?" subtitle="Pause class messages for a break, strike or exams" onPress={() => router.push('/companion/school' as Href)} />
      </Panel>
      {Platform.OS === 'android' && perm === 'granted' && <OnTimeOnAndroid />}
      <ServerNotificationPrefs />
    </>
  );
}

/** "Ask classmates" privacy (GET/PUT /classmates/settings). Hidden until the server has the feature. */
function ClassmatesPrivacy() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useSession();
  const [s, setS] = useState<ClassmateSettings | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    getClassmateSettings()
      .then(setS)
      .catch(() => setS(null)); // not switched on yet, or offline: nothing to show
  }, [user]);

  if (!user || !s) return null;

  const set = (key: keyof ClassmateSettings, value: boolean) => {
    const before = s;
    setS({ ...s, [key]: value });
    setError('');
    saveClassmateSettings({ [key]: value }).catch((e) => {
      setS(before);
      setError(e instanceof Error ? e.message : 'Couldn’t save that. Please try again.');
    });
  };

  return (
    <Panel title="Classmates" subtitle="Who can ask you for notes, and who sees your requests">
      <Toggle
        title="Take part in Ask classmates"
        desc="See requests from your department and level, and let classmates see yours (first name only)"
        value={s.classmates_visible}
        onChange={(v) => set('classmates_visible', v)}
      />
      <Divider />
      <Toggle
        title="Notify me about requests"
        desc="When a classmate asks for notes you might have (at most 3 a day)"
        value={s.notify_classmate_requests}
        onChange={(v) => set('notify_classmate_requests', v)}
      />
      {!!error && <Text style={[styles.toggleDesc, { color: colors.danger }]}>{error}</Text>}
    </Panel>
  );
}

/** Account-level notification settings (GET/PUT /notifications/preferences). */
function ServerNotificationPrefs() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { user } = useSession();
  const [prefs, setPrefs] = useState<NotificationPrefs | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    getServerNotificationPrefs()
      .then(setPrefs)
      .catch((e) => setError(e instanceof Error ? e.message : 'Couldn’t load your account settings.'));
  }, [user]);

  if (!user) return null;

  const set = (key: keyof NotificationPrefs, value: boolean) => {
    if (!prefs) return;
    const before = prefs;
    setPrefs({ ...prefs, [key]: value });
    setError('');
    saveServerNotificationPrefs({ [key]: value }).catch((e) => {
      setPrefs(before);
      setError(e instanceof Error ? e.message : 'Couldn’t save that. Please try again.');
    });
  };

  return (
    <Panel title="From Zuri" subtitle="Saved in your account. Phone alerts from Zuri’s server start once its sender is live; class and deadline reminders above already work.">
      {!prefs ? (
        <Text style={styles.toggleDesc}>{error || 'Loading…'}</Text>
      ) : (
        <>
          <Toggle title="Phone notifications" desc="Allow Zuri’s server to notify this account" value={prefs.push_enabled} onChange={(v) => set('push_enabled', v)} />
          <Divider />
          <Toggle title="Email" desc="Summaries and important updates by email" value={prefs.email_enabled} onChange={(v) => set('email_enabled', v)} />
          <Divider />
          <Toggle title="Document ready" desc="When Zuri has finished reading an upload" value={prefs.notify_on_material_processed} onChange={(v) => set('notify_on_material_processed', v)} />
          <Divider />
          <Toggle title="Study reminders" desc="Nudges to keep your streak going" value={prefs.notify_on_study_reminder} onChange={(v) => set('notify_on_study_reminder', v)} />
          <Divider />
          <Toggle title="Quiz results" desc="When a quiz is graded" value={prefs.notify_on_quiz_completion} onChange={(v) => set('notify_on_quiz_completion', v)} />
          <Divider />
          <Toggle title="Streaks" desc="When you reach a study streak" value={prefs.notify_on_streak_achievement} onChange={(v) => set('notify_on_streak_achievement', v)} />
          <Divider />
          <Toggle title="Goals" desc="When you complete a goal" value={prefs.notify_on_goal_completion} onChange={(v) => set('notify_on_goal_completion', v)} />
          {!!error && <Text style={[styles.toggleDesc, { color: colors.danger }]}>{error}</Text>}
        </>
      )}
    </Panel>
  );
}

function Recording() {
  const styles = useStyles();
  const backup = useFlag('recording');
  const { state, updatePreferences } = useAcademic();
  const p = state.preferences;
  return (
    <Panel>
      <Options
        label="AUDIO QUALITY"
        options={[{ key: 'standard', label: 'Standard (recommended)' }, { key: 'high', label: 'High' }]}
        value={p.recordingQuality}
        onChange={(v) => updatePreferences({ recordingQuality: v as 'standard' | 'high' })}
      />
      <Text style={styles.hint}>
        Standard records 16 kHz mono speech, which transcribes just as accurately and uses about half the space (roughly 30 MB per hour). High uses
        44.1 kHz.
      </Text>
      {Platform.OS !== 'web' && (
        <>
          <Divider />
          <Toggle
            title="Record with the phone locked"
            desc="On: recording carries on when your phone locks or you use another app. There’s no live text; Zuri makes the transcript once the recording has uploaded. Off: live text, with Zuri open on the screen."
            value={!!p.recordLocked}
            onChange={(v) => updatePreferences({ recordLocked: v })}
          />
        </>
      )}
      <Divider />
      <Toggle
        title="Keep audio after processing"
        desc="Off: delete each recording once its transcript and notes are ready, to save space. You won’t be able to replay it."
        value={p.keepAudio}
        onChange={(v) => updatePreferences({ keepAudio: v })}
      />
      {backup && (
        <>
          <Divider />
          <Toggle
            title="Upload recordings on Wi-Fi only"
            desc="Zuri keeps a copy of each recording: 10 days on the free plan, longer on a paid plan. Off: recordings upload on mobile data too (up to about 115 MB per hour)."
            value={p.uploadOnWifiOnly !== false}
            onChange={(v) => updatePreferences({ uploadOnWifiOnly: v })}
          />
        </>
      )}
    </Panel>
  );
}

function Assistant() {
  const styles = useStyles();
  const { state, updatePreferences } = useAcademic();
  const p = state.preferences;
  return (
    <>
      <Panel>
        <Options
          label="ANSWER STYLE"
          options={[{ key: 'concise', label: 'Concise · 2 sources' }, { key: 'detailed', label: 'Detailed · 4 sources' }]}
          value={p.aiAnswerStyle}
          onChange={(v) => updatePreferences({ aiAnswerStyle: v as 'concise' | 'detailed' })}
        />
        <Divider />
        <Toggle
          title="Personalised recommendations"
          desc="Use your quiz answers and study history to suggest what to review. Off: you’ll still get deadline and class alerts."
          value={p.aiPersonalise}
          onChange={(v) => updatePreferences({ aiPersonalise: v })}
        />
        <Divider />
        <Toggle title="Always show sources" desc="Every answer links to the lecture moment or passage it came from" value onChange={() => {}} />
      </Panel>
      <Text style={styles.hint}>
        {isBackendConfigured
          ? 'Answers come from the Zuri server using your sources.'
          : 'Ask Zuri currently answers by quoting your own lectures and materials. AI-written answers arrive when the server is connected.'}
      </Text>
    </>
  );
}

function University() {
  const styles = useStyles();
  const { state } = useAcademic();
  return (
    <>
      <Panel>
        <ListRow icon="business-outline" title={state.university} subtitle={`${state.faculty} · ${state.department}`} />
        <Divider />
        <ListRow
          icon="id-card-outline"
          title={state.matricNumber || 'No matric number'}
          subtitle="Student verification"
          right={
            <StatusBadge
              status={state.verification === 'verified' ? 'good' : state.verification === 'pending' ? 'warning' : 'critical'}
              label={state.verification === 'verified' ? 'Verified' : state.verification === 'pending' ? 'Pending' : 'Not verified'}
            />
          }
          onPress={() => router.push('/profile/academic' as Href)}
        />
      </Panel>
      <UniversityAccountPanel />
      <Panel title="University systems">
        {['Student records & enrollment', 'Official timetable', 'Learning management system'].map((s, i) => (
          <View key={s}>
            {i > 0 && <Divider />}
            <ListRow title={s} right={<StatusBadge status="warning" label="Not connected" />} />
          </View>
        ))}
        <Text style={styles.hint}>When your university connects to Zuri, your courses, timetable and verification sync here automatically.</Text>
      </Panel>
    </>
  );
}

function Privacy() {
  const styles = useStyles();
  const backup = useFlag('recording');
  const { state } = useAcademic();
  const { signOut } = useSession();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { assessments } = usePlanner();
  const { events } = useProgress();
  const { conversations } = useConversations();
  const research = useResearch();
  const [confirm, setConfirm] = useState(false);
  const [msg, setMsg] = useState('');

  const exportData = async () => {
    const data = {
      exportedAt: new Date().toISOString(),
      app: 'Zuri',
      profile: { ...state },
      lectures: lectures.map(({ audioUri, ...l }) => l),
      materials: materials.map(({ uri, ...m }) => m),
      assessments,
      learningHistory: events,
      conversations,
      research: { projects: research.projects, papers: research.papers, saved: research.saved },
    };
    const json = JSON.stringify(data, null, 2);
    try {
      if (Platform.OS === 'web') {
        await Share.share({ message: json });
      } else {
        const file = new File(Paths.cache, 'zuri-data-export.json');
        await file.write(json);
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Your Zuri data' });
      }
      setMsg(`Exported ${(json.length / 1024).toFixed(0)} KB of data.`);
    } catch {
      setMsg('Export didn’t complete. Try again.');
    }
  };

  return (
    <>
      {FEATURES.classmates && <ClassmatesPrivacy />}
      <Panel title="What’s stored">
        <Text style={styles.body}>
          Your profile, courses, timetable, {lectures.length} lectures, {materials.length} materials, deadlines, learning history, conversations and
          research are saved on this phone. {backup
            ? 'Recordings are also uploaded to Zuri, which keeps its copy for 10 days on the free plan and longer on a paid plan.'
            : 'Recordings and files stay on the phone until you choose to process them.'}
        </Text>
      </Panel>
      <Panel>
        <ListRow icon="download-outline" title="Export my data" subtitle="Everything above as a JSON file (recordings and files not included)" onPress={exportData} />
        <Divider />
        <ListRow icon="trash-outline" title="Delete all my data" subtitle="Remove everything from this phone and sign out" onPress={() => setConfirm(true)} />
      </Panel>
      {!!msg && <Text style={styles.hint}>{msg}</Text>}
      <Panel title="Legal">
        <ListRow icon="shield-checkmark-outline" title="Privacy policy" subtitle="What Zuri collects, why, and your choices" onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})} />
        <Divider />
        <ListRow icon="document-text-outline" title="Terms" subtitle="The rules for using Zuri" onPress={() => Linking.openURL(TERMS_URL).catch(() => {})} />
      </Panel>
      <ConfirmSheet
        visible={confirm}
        title="Delete all your data?"
        message="Lectures, recordings, materials, notes, deadlines, history, conversations and research are permanently removed from this phone. This can’t be undone."
        confirmLabel="Delete everything"
        destructive
        onCancel={() => setConfirm(false)}
        onConfirm={async () => {
          setConfirm(false);
          await resetAllData();
          signOut();
          router.replace('/onboarding/welcome' as Href);
        }}
      />
    </>
  );
}

function Account() {
  const { state } = useAcademic();
  const { signOut, user } = useSession();
  return (
    <>
      <Panel>
        <ListRow icon="person-outline" title={state.studentName || 'Name not set'} subtitle="Name" onPress={() => router.push('/profile/academic' as Href)} />
        <Divider />
        <ListRow icon="mail-outline" title={user?.email || state.email || 'Not set'} subtitle="Email" />
        <Divider />
        <ListRow
          icon="key-outline"
          title="Change password"
          subtitle={user ? 'Needs your current password' : 'Sign in first'}
          onPress={user ? () => router.push('/account/password' as Href) : undefined}
        />
        <Divider />
        <ListRow
          icon="phone-portrait-outline"
          title="Signed-in devices"
          subtitle="See where you’re signed in, or sign out everywhere"
          onPress={user ? () => router.push('/account/devices' as Href) : undefined}
        />
      </Panel>
      <Panel>
        <ListRow
          icon="log-out-outline"
          title="Sign out"
          onPress={() => {
            signOut();
            router.replace('/onboarding/welcome' as Href);
          }}
        />
        <Divider />
        <ListRow
          icon="trash-outline"
          title="Delete account"
          subtitle={user ? 'Permanently deletes your account and all your data' : 'Sign in first'}
          onPress={user ? () => router.push('/account/delete' as Href) : undefined}
        />
      </Panel>
    </>
  );
}

const FAQ = [
  { q: 'How do I record a lecture?', a: 'Tap Start Recording on Home, or Record on a course. Keep your phone face-up near the lecturer. When you stop, tap Save & process.' },
  { q: 'Which files can Zuri read?', a: 'PDFs with selectable text and plain text files. Word, PowerPoint, photos and lecture recordings can’t be read yet; recordings stay saved on your phone until they can.' },
  { q: 'Does Zuri work offline?', a: 'Yes. Recordings, notes, quizzes and saved papers work offline. Uploads wait and resume automatically when you’re back online.' },
  { q: 'How are mastery levels worked out?', a: 'From your recent quiz answers and flashcard ratings on each topic. Newer answers count more. Topics stay “Not tested yet” until you practise them.' },
  { q: 'Where is my data stored?', a: 'On this phone, and in your Zuri account when you’re signed in: uploads, practice quizzes, study progress, goals and notification settings. You can export or delete what’s on this phone in Privacy & data.' },
  { q: 'Who can see what I share?', a: 'Everyone in the course you share it with, including people who join later, or only the contact you send it to. They see your name and username. To take something back, open it and tap Remove.' },
  { q: 'How do I report or block someone?', a: 'Open what they shared, or tap their name in People or a course’s Members. Zuri reviews every report. Blocking hides what they share and stops them adding you or sending you things.' },
];

function Help() {
  const styles = useStyles();
  const { colors } = useTheme();
  const [open, setOpen] = useState<number | null>(0);
  const [testSent, setTestSent] = useState(false);
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const report = () =>
    Share.share({
      message: `Zuri problem report\n\nWhat happened:\n\nWhat I expected:\n\nApp version ${version} · ${Platform.OS} ${String(Platform.Version)}`,
    });
  return (
    <>
      <Panel title="Frequently asked questions">
        {FAQ.map((f, i) => (
          <View key={f.q}>
            {i > 0 && <Divider />}
            <Pressable style={styles.faqQ} onPress={() => setOpen(open === i ? null : i)} accessibilityRole="button" accessibilityState={{ expanded: open === i }}>
              <Text style={styles.toggleTitle}>{f.q}</Text>
              <Ionicons name={open === i ? 'chevron-up' : 'chevron-down'} size={18} color={colors['text-subtle']} />
            </Pressable>
            {open === i && <Text style={styles.faqA}>{f.a}</Text>}
          </View>
        ))}
      </Panel>
      <Panel>
        <ListRow icon="chatbox-ellipses-outline" title="Report a problem" subtitle="Share a report by email or messaging" onPress={report} />
        <Divider />
        <ListRow icon="play-circle-outline" title="Watch the intro again" onPress={() => router.push('/onboarding' as Href)} />
        <Divider />
        <ListRow icon="information-circle-outline" title={`Zuri ${version}`} subtitle={`${Platform.OS === 'ios' ? 'iOS' : Platform.OS === 'android' ? 'Android' : 'Web'} · Expo SDK 58`} />
        {process.env.EXPO_PUBLIC_DIAGNOSTICS === '1' && (
          <>
            <Divider />
            <ListRow
              icon="bug-outline"
              title={monitoringEnabled ? 'Crash reporting is on' : 'Crash reporting is off'}
              subtitle={
                monitoringEnabled
                  ? testSent
                    ? 'Test error sent. It shows in Sentry → Issues within a minute.'
                    : 'Tap to send a test error to Sentry'
                  : 'This build has no Sentry key (EXPO_PUBLIC_SENTRY_DSN)'
              }
              onPress={monitoringEnabled ? () => setTestSent(sendTestError()) : undefined}
            />
          </>
        )}
      </Panel>
    </>
  );
}

const useStyles = makeStyles((t) => ({
  toggle: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingVertical: t.space[3] },
  toggleTitle: { ...t.type.subhead, color: t.colors.text, flexShrink: 1 },
  toggleDesc: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: 2 },
  label: { ...t.type.eyebrow, color: t.colors['text-subtle'] },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  hint: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: t.space[2] },
  body: { ...t.type.footnote, color: t.colors['text-muted'] },
  primarySm: { alignSelf: 'flex-start', backgroundColor: t.colors.primary, borderRadius: t.radius.md, paddingHorizontal: t.space[4], paddingVertical: t.space[2], marginBottom: t.space[2] },
  primarySmText: { ...t.type.caption, color: t.colors['on-primary'] },
  faqQ: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: t.space[3], paddingVertical: t.space[3] },
  faqA: { ...t.type.footnote, color: t.colors['text-muted'], paddingBottom: t.space[3] },
}));
