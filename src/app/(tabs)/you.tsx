import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useAcademic } from '@/context/academic-context';
import { FEATURES } from '@/constants/features';
import { useSession } from '@/context/session-context';
import { useLectures } from '@/context/lectures-context';
import { useProgress } from '@/context/progress-context';
import { openTutorial } from '@/components/tutorial/tutorial-store';
import { ScreenShell, Panel, ListRow, Divider, StatusBadge } from '@/components/dashboard';
import { localDateKey } from '@/utils/planner';
import { formatDuration } from '@/utils/time';
import { buildDescription } from '@/constants/build';
import { checkForAppUpdate, onUpdateStatus, restartIntoUpdate, updateStatus, type UpdateStatus } from '@/services/app-updates';
import type { IoniconName } from '@/types/lecture';
import { atSecondary, refreshAccess, useAccess } from '@/services/access-api';
import { makeStyles, useAppearance, useTheme } from '@/theme';

type Row = { icon: IoniconName; title: string; subtitle: string; href?: string; onPress?: () => void };

const APPEARANCE = { system: 'Same as your phone', light: 'Light', dark: 'Dark' };

/** Profile hub: identity, quick stats, and every profile, preference and account screen. */
export default function YouScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { state } = useAcademic();
  const { signOut } = useSession();
  const { lectures } = useLectures();
  const { events } = useProgress();
  const p = state.preferences;
  const { preference } = useAppearance();
  const access = useAccess();
  useEffect(() => {
    if (!access) refreshAccess().catch(() => {});
  }, [access]);

  const name = state.studentName || 'Student';
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || 'S';
  const minutes = events.filter((e) => e.type === 'study-session').reduce((n, e) => n + (e.minutes ?? 0), 0);
  const streak = useMemo(() => {
    const active = new Set(events.map((e) => localDateKey(new Date(e.at))));
    let n = 0;
    const d = new Date();
    if (!active.has(localDateKey(d))) d.setDate(d.getDate() - 1);
    while (active.has(localDateKey(d))) {
      n++;
      d.setDate(d.getDate() - 1);
    }
    return n;
  }, [events]);

  const profile: Row[] = [
    { icon: 'sunny-outline', title: 'Today with Zuri', subtitle: 'A question, a fact and a challenge for today', href: '/companion' },
    { icon: 'stats-chart-outline', title: 'Your week', subtitle: 'What you studied, what’s strong and what to try next', href: '/companion/week' },
    { icon: 'school-outline', title: 'Academic profile', subtitle: `${state.department} · ${state.level} · ${state.semester}`, href: '/profile/academic' },
    { icon: 'analytics-outline', title: 'Learning profile', subtitle: 'Strengths, growth areas and study habits', href: '/profile/learning' },
    { icon: 'flag-outline', title: 'Goals', subtitle: `Target ${p.targetGpa} · ${state.goals.filter((g) => !g.done).length} open goals`, href: '/profile/goals' },
    { icon: 'server-outline', title: 'Knowledge & memory', subtitle: 'What Zuri keeps about your learning', href: '/profile/knowledge' },
    { icon: 'school-outline', title: 'Course groups', subtitle: 'Join your lecturers’ courses and see who’s in them', href: '/groups' },
    { icon: 'library-outline', title: 'Shared with you', subtitle: 'Notes, flashcards, quizzes and files from your courses and contacts', href: '/library' },
    { icon: 'people-outline', title: 'People', subtitle: 'Your username, contacts and invite code', href: '/people' },
  ];
  if (atSecondary(access, 'student')) profile.unshift({ icon: 'ribbon-outline', title: 'Report cards', subtitle: 'Your results, term by term', href: '/profile/results' });
  const prefs: Row[] = [
    { icon: 'contrast-outline', title: 'Appearance', subtitle: APPEARANCE[preference], href: '/settings/appearance' },
    { icon: 'book-outline', title: 'Study preferences', subtitle: `${p.weeklyStudyHours} h a week · ${p.sessionSize}-item sessions`, href: '/settings/study' },
    { icon: 'notifications-outline', title: 'Notifications', subtitle: p.lectureReminders ? `Class reminders ${p.reminderLeadMinutes} min before` : 'Class reminders off', href: '/settings/notifications' },
    { icon: 'mic-outline', title: 'Recording', subtitle: `${p.recordingQuality === 'high' ? 'High' : 'Standard'} quality · ${p.keepAudio ? 'keep audio' : 'delete audio after processing'}`, href: '/settings/recording' },
    { icon: 'sparkles-outline', title: 'Zuri assistant', subtitle: `${p.aiAnswerStyle === 'concise' ? 'Concise' : 'Detailed'} answers · personalisation ${p.aiPersonalise ? 'on' : 'off'}`, href: '/settings/ai' },
  ];
  const account: Row[] = [
    { icon: 'business-outline', title: 'Connected university', subtitle: state.university, href: '/settings/university' },
    { icon: 'shield-checkmark-outline', title: 'Privacy & data', subtitle: 'Export or delete your data, privacy policy, terms', href: '/settings/privacy' },
    { icon: 'diamond-outline', title: 'Your plan', subtitle: 'Free or Zuri Plus, and your AI use this month', href: '/billing' },
    { icon: 'person-circle-outline', title: 'Account', subtitle: state.email || 'Email, password, sign out', href: '/settings/account' },
    ...(FEATURES.studentOnlyLaunch
      ? []
      : ([
          { icon: 'swap-horizontal-outline', title: 'Switch account', subtitle: 'Lecturer, school roles or parent', href: '/accounts' },
          { icon: 'heart-outline', title: 'Parents and guardians', subtitle: 'Who can follow how you’re doing', href: '/profile/parents' },
        ] satisfies Row[])),
    { icon: 'bulb-outline', title: 'How Zuri works', subtitle: 'A short tour of the main features', onPress: openTutorial },
    { icon: 'help-circle-outline', title: 'Help & support', subtitle: 'FAQs, report a problem, app version', href: '/settings/help' },
  ];

  const verification =
    state.verification === 'verified'
      ? { status: 'good' as const, label: 'Verified student' }
      : state.verification === 'pending'
        ? { status: 'warning' as const, label: 'Verification pending' }
        : { status: 'critical' as const, label: 'Not verified' };

  return (
    <ScreenShell eyebrow="YOU" title="Profile">
      <Pressable style={styles.idCard} onPress={() => router.push('/profile/academic' as Href)} accessibilityRole="button">
        <View style={styles.avatar}>
          <Text style={styles.initials}>{initials}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.uni}>{state.university}</Text>
          <View style={{ marginTop: 6, alignSelf: 'flex-start' }}>
            <StatusBadge status={verification.status} label={verification.label} />
          </View>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors['text-subtle']} />
      </Pressable>

      <View style={styles.stats}>
        <Stat value={`${lectures.length}`} label="lectures" />
        <View style={styles.divider} />
        <Stat value={formatDuration(minutes * 60)} label="studied" />
        <View style={styles.divider} />
        <Stat value={`${streak}`} label="day streak" />
      </View>

      <Section title="Profile" rows={profile} />
      <Section title="Preferences" rows={prefs} />
      <Section title="Account" rows={account} />

      <Pressable
        style={styles.signOut}
        onPress={() => {
          signOut();
          router.replace('/onboarding/welcome' as Href);
        }}
      >
        <Ionicons name="log-out-outline" size={18} color={colors.danger} />
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
      <Text style={styles.build}>{buildDescription()}</Text>
      <UpdateCheck />
    </ScreenShell>
  );
}

const UPDATE_WORDS: Record<UpdateStatus, string> = {
  idle: 'Check for updates',
  checking: 'Checking for updates…',
  downloading: 'Downloading the update…',
  ready: 'Update ready · Restart now',
  'up-to-date': 'You have the latest version · Check again',
  error: 'Couldn’t check. Tap to try again',
};

/** Testers can pull the newest update by hand (it also happens on its own). */
function UpdateCheck() {
  const styles = useStyles();
  const [status, setStatus] = useState<UpdateStatus>(updateStatus());
  useEffect(() => onUpdateStatus(setStatus), []);
  if (__DEV__) return null;
  const busy = status === 'checking' || status === 'downloading';
  return (
    <Pressable
      onPress={() => (status === 'ready' ? restartIntoUpdate() : checkForAppUpdate(true))}
      disabled={busy}
      style={styles.updateBtn}
      accessibilityRole="button"
      accessibilityState={{ busy }}
      accessibilityLabel={UPDATE_WORDS[status]}
    >
      <Text style={styles.updateText}>{UPDATE_WORDS[status]}</Text>
    </Pressable>
  );
}

function Section({ title, rows }: { title: string; rows: Row[] }) {
  const styles = useStyles();
  return (
    <View>
      <Text style={styles.sectionLabel}>{title.toUpperCase()}</Text>
      <Panel>
        {rows.map((r, i) => (
          <View key={r.title}>
            {i > 0 && <Divider />}
            <ListRow icon={r.icon} title={r.title} subtitle={r.subtitle} onPress={r.onPress ?? (() => router.push(r.href as Href))} />
          </View>
        ))}
      </Panel>
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  idCard: { flexDirection: 'row', alignItems: 'center', gap: t.space[4], backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4] , boxShadow: t.shadows.card },
  avatar: { width: 60, height: 60, borderRadius: t.radius.full, backgroundColor: t.colors.tint, alignItems: 'center', justifyContent: 'center' },
  initials: { ...t.type['title-2'], color: t.colors.text },
  name: { ...t.type['title-2'], color: t.colors.text },
  uni: { ...t.type.footnote, color: t.colors['text-subtle'], marginTop: 2 },
  stats: { flexDirection: 'row', alignItems: 'center', backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, paddingVertical: t.space[4] , boxShadow: t.shadows.card },
  divider: { width: 1, height: 28, backgroundColor: t.colors.border },
  statValue: { ...t.type['title-2'], color: t.colors.text },
  statLabel: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: 2 },
  sectionLabel: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginBottom: t.space[2], marginTop: t.space[1] },
  signOut: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space[2], height: 50, borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors['danger-container'], backgroundColor: t.colors['danger-container'] },
  build: { ...t.type.caption, color: t.colors['text-subtle'], textAlign: 'center', marginTop: t.space[1] },
  signOutText: { ...t.type.subhead, color: t.colors.danger },
  updateBtn: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  updateText: { ...t.type.caption, color: t.colors['text-muted'], textDecorationLine: 'underline' },
}));
