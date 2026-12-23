import React from 'react';
import { Tabs } from 'expo-router';
import { ZuriBottomTabBar, type ZuriTabIcon } from '@/components/zuri-bottom-tab-bar';
import { RoleGate } from '@/components/role-gate';
import { PreviewBanner } from '@/components/preview-banner';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';
import { Tutorial } from '@/components/tutorial/tutorial';

const ICONS: Record<string, ZuriTabIcon> = {
  index: { outline: 'today-outline', filled: 'today' },
  courses: { outline: 'library-outline', filled: 'library' },
  insights: { outline: 'analytics-outline', filled: 'analytics' },
  tools: { outline: 'create-outline', filled: 'create' },
  profile: { outline: 'person-outline', filled: 'person' },
};

export default function LecturerTabsLayout() {
  const words = useSchoolWords();
  return (
    <RoleGate role="lecturer">
      <Tabs
        tabBar={(props) => (
          <>
            <PreviewBanner edge="top" message={`Your school confirms ${words.teacher} accounts.`} />
            <ZuriBottomTabBar {...props} icons={ICONS} />
          </>
        )}
        screenOptions={{ headerShown: false }}
      >
        <Tabs.Screen name="index" options={{ title: 'Today' }} />
        <Tabs.Screen name="courses" options={{ title: capital(words.courses) }} />
        <Tabs.Screen name="insights" options={{ title: 'Insights' }} />
        <Tabs.Screen name="tools" options={{ title: 'Tools' }} />
        <Tabs.Screen name="profile" options={{ title: 'Profile' }} />
      </Tabs>
      <Tutorial role="lecturer" />
    </RoleGate>
  );
}
