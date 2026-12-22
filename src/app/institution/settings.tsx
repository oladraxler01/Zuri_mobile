import React from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ZuriFonts } from '@/constants/zuri-theme';
import { UI } from '@/constants/zuri-ui';
import { useInstitution } from '@/context/institution-context';
import { useSession } from '@/context/session-context';
import { ScreenShell, Panel, ListRow, Divider } from '@/components/dashboard';
import { SETTINGS_SECTIONS } from '@/constants/settings-sections';

/** Institution settings hub. */
export default function InstitutionSettingsScreen() {
  const { hierarchy, lecturers, can } = useInstitution();
  const sections = SETTINGS_SECTIONS.filter((s) => s.available && (!s.needs || can(s.needs)));
  const { signOut } = useSession();
  const detail: Record<string, string> = {
    ...(hierarchy ? { institution: hierarchy.name } : {}),
    staff: `${lecturers.length} ${lecturers.length === 1 ? 'lecturer' : 'lecturers'}`,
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
        <ListRow icon="person-circle-outline" title="Account" subtitle="Email, password, delete account" onPress={() => router.push('/settings/account' as Href)} />
      </Panel>

      <Pressable
        style={styles.signOut}
        onPress={() => {
          signOut();
          router.replace('/onboarding/welcome' as Href);
        }}
      >
        <Ionicons name="log-out-outline" size={18} color={UI.error} />
        <Text style={styles.signOutText}>Sign out</Text>
      </Pressable>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  signOut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    borderColor: UI.errorSoft,
    backgroundColor: '#fff8f7',
  },
  signOutText: { fontFamily: ZuriFonts.labelSmBold, fontSize: 14, color: UI.error },
});
