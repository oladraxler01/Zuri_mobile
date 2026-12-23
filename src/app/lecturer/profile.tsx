import React, { useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLecturer } from '@/context/lecturer-context';
import { useSession } from '@/context/session-context';
import { openTutorial } from '@/components/tutorial/tutorial-store';
import { ScreenShell, Panel, ListRow, Divider, StatusBadge } from '@/components/dashboard';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';
import { makeStyles, useTheme } from '@/theme';

/** Lecturer profile, verification and account. */
export default function LecturerProfileScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { profile, courses, updateProfile } = useLecturer();
  const { signOut } = useSession();
  const [staffId, setStaffId] = useState(profile.staffId);

  const initials = profile.fullName.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase()).join('') || capital(words.teacher)[0];
  const verification = profile.verified
    ? { status: 'good' as const, label: 'Verified' }
    : profile.staffId
      ? { status: 'warning' as const, label: 'Pending verification' }
      : { status: 'critical' as const, label: 'Not verified' };

  return (
    <ScreenShell eyebrow={words.teacher.toUpperCase()} title="Profile">
      <Panel>
        <View style={styles.idRow}>
          <View style={styles.avatar}>
            <Text style={styles.initials}>{initials}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>
              {profile.title} {profile.fullName || 'Your name'}
            </Text>
            <Text style={styles.dept}>{profile.department}</Text>
            <View style={{ marginTop: 6, alignSelf: 'flex-start' }}>
              <StatusBadge status={verification.status} label={verification.label} />
            </View>
          </View>
        </View>
      </Panel>

      <Panel title="Verification" subtitle={`Your ${words.school} confirms your staff ID before ${words.courses} go live to students`}>
        <View style={styles.idInputRow}>
          <TextInput
            style={styles.input}
            value={staffId}
            onChangeText={setStaffId}
            placeholder={`Staff ID e.g. ${words.staffIdExample}`}
            placeholderTextColor={colors['text-subtle']}
            autoCapitalize="characters"
          />
          <Pressable
            style={[styles.save, staffId.trim() === profile.staffId && { opacity: 0.4 }]}
            disabled={staffId.trim() === profile.staffId}
            onPress={() => updateProfile({ staffId: staffId.trim(), verified: false })}
          >
            <Text style={styles.saveText}>Submit</Text>
          </Pressable>
        </View>
        {!!profile.staffId && !profile.verified && (
          <Text style={styles.hint}>Submitted. Verification completes when your {words.school} account is connected.</Text>
        )}
      </Panel>

      <Panel title="Teaching">
        <ListRow
          icon="library-outline"
          title={`${capital(words.courses)} you teach`}
          subtitle={courses.map((c) => c.code).join(', ') || 'None'}
          onPress={() => router.push('/onboarding/lecturer-setup' as Href)}
        />
        <Divider />
        <ListRow icon="person-outline" title="Edit profile" subtitle="Title, name, department" onPress={() => router.push('/onboarding/lecturer-setup' as Href)} />
        <Divider />
        <ListRow icon="contrast-outline" title="Appearance" subtitle="Light, dark, or the same as your phone" onPress={() => router.push('/settings/appearance' as Href)} />
        <Divider />
        <ListRow icon="swap-horizontal-outline" title="Switch account" subtitle="Every way you use Zuri" onPress={() => router.push('/accounts' as Href)} />
        <Divider />
        <ListRow icon="bulb-outline" title="How Zuri works" subtitle="A short tour of the main features" onPress={openTutorial} />
      </Panel>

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
    </ScreenShell>
  );
}

const useStyles = makeStyles((t) => ({
  idRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[4] },
  avatar: { width: 60, height: 60, borderRadius: t.radius.full, backgroundColor: t.colors.tint, alignItems: 'center', justifyContent: 'center' },
  initials: { ...t.type['title-2'], color: t.colors.text },
  name: { ...t.type['title-2'], color: t.colors.text },
  dept: { ...t.type.footnote, color: t.colors['text-subtle'], marginTop: 2 },
  idInputRow: { flexDirection: 'row', gap: t.space[3] },
  input: { ...t.type.callout,
    flex: 1,
    height: 48,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors.surface,
    paddingHorizontal: t.space[4],
    color: t.colors.text,
  },
  save: { height: 48, borderRadius: t.radius.md, backgroundColor: t.colors.primary, paddingHorizontal: t.space[4], justifyContent: 'center' },
  saveText: { ...t.type.subhead, color: t.colors['on-primary'] },
  hint: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: t.space[2] },
  signOut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[2],
    height: 50,
    borderRadius: t.radius.md,
    borderWidth: 1,
    borderColor: t.colors['danger-container'],
    backgroundColor: t.colors['danger-container'],
  },
  signOutText: { ...t.type.subhead, color: t.colors.danger },
}));
