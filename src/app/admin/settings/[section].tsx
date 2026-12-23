import React from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { useInstitution } from '@/context/institution-context';
import { ScreenShell, Panel, ListRow, Divider } from '@/components/dashboard';
import { EmptyState } from '@/components/states/state-view';
import { SchoolState } from '@/components/admin/school-state';
import { settingsSections } from '@/constants/settings-sections';
import { SchoolNotices } from '@/components/admin/school-notices';
import { SchoolAudit } from '@/components/admin/school-audit';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';

/** One Settings section. Only sections the server supports show data; the rest say so. */
export default function SettingsSectionScreen() {
  const words = useSchoolWords();
  const { section } = useLocalSearchParams<{ section: string }>();
  const meta = settingsSections(words).find((s) => s.key === section);

  return (
    <ScreenShell back eyebrow="SETTINGS" title={meta?.title ?? 'Settings'} edges={['top', 'bottom']}>
      {section === 'institution' ? (
        <SchoolState>
          <InstitutionDetails />
        </SchoolState>
      ) : section === 'notifications' ? (
        <SchoolState>
          <SchoolNotices />
        </SchoolState>
      ) : section === 'audit' ? (
        <SchoolState>
          <SchoolAudit />
        </SchoolState>
      ) : section === 'staff' ? (
        <EmptyState
          compact
          icon="people-outline"
          title={capital(words.teachers)}
          message={`${capital(words.teachers)} join from the app and ask to teach at your school. Check their staff IDs in ${capital(words.teacher)} overview.`}
          primary={{ label: `Open ${capital(words.teacher)} overview`, onPress: () => router.push('/admin/lecturers' as Href) }}
        />
      ) : (
        <EmptyState icon="construct-outline" title="Not available yet" message="Zuri doesn't support this for schools yet. It will appear here when it does." />
      )}
    </ScreenShell>
  );
}

function InstitutionDetails() {
  const words = useSchoolWords();
  const { hierarchy, institutionId } = useInstitution();
  const faculties = hierarchy?.faculties ?? [];
  const rows = [
    { title: 'Name', subtitle: hierarchy?.name || 'Not set' },
    { title: 'Short code', subtitle: hierarchy?.code || 'Not set' },
    { title: 'Email domain', subtitle: hierarchy?.domain || 'Not set' },
    { title: capital(words.faculties), subtitle: `${faculties.length}` },
    { title: 'Zuri ID', subtitle: institutionId ?? '' },
  ];
  return (
    <Panel subtitle="To change these details, contact support@zurilearn.com.">
      {rows.map((r, i) => (
        <View key={r.title}>
          {i > 0 && <Divider />}
          <ListRow title={r.title} subtitle={r.subtitle} />
        </View>
      ))}
    </Panel>
  );
}
