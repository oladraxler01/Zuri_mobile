import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useInstitution } from '@/context/institution-context';
import { useSession } from '@/context/session-context';
import { ScreenShell, Panel, ListRow, Divider } from '@/components/dashboard';
import { useSchoolWords } from '@/context/school-words-context';
import { settingsSections } from '@/constants/settings-sections';
import { makeStyles, useTheme } from '@/theme';

/** Institution settings hub. */
export default function InstitutionSettingsScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { hierarchy, lecturers, can } = useInstitution();
  const sections = settingsSections(words).filter((s) => s.available && (!s.needs || can(s.needs)));
  const { signOut } = useSession();
  const detail: Record<string, string> = {
    ...(hierarchy ? { institution: hierarchy.name } : {}),
    staff: `${lecturers.length} ${lecturers.length === 1 ? words.teacher : words.teachers}`,
  };

  return (
    <ScreenShell eyebrow="ADMINISTRATION" title="Settings">
      <Panel>
        {sections.map((s, i) => (
          <View key={s.key}>
            {i > 0 && <Divider />}
            <ListRow icon={s.icon} title={s.title} subtitle={detail[s.key] ?? s.desc} onPress={() => router.push((s.href ?? `/admin/settings/${s.key}`) as Href)} />
          </View>
        ))}
        <Divider />
        <ListRow icon="swap-horizontal-outline" title="Switch account" subtitle="Every way you use Zuri" onPress={() => router.push('/accounts' as Href)} />
        <Divider />
        <ListRow icon="contrast-outline" title="Appearance" subtitle="Light, dark, or the same as your phone" onPress={() => router.push('/settings/appearance' as Href)} />
        <Divider />
        <ListRow icon="person-circle-outline" title="Account" subtitle="Email, password, delete account" onPress={() => router.push('/settings/account' as Href)} />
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
