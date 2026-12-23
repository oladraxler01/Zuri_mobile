import React from 'react';
import { Tabs } from 'expo-router';
import { ZuriBottomTabBar, type ZuriTabIcon } from '@/components/zuri-bottom-tab-bar';
import { RoleGate } from '@/components/role-gate';
import { PreviewBanner } from '@/components/preview-banner';
import { useSchoolWords } from '@/context/school-words-context';

const ICONS: Record<string, ZuriTabIcon> = {
  index: { outline: 'grid-outline', filled: 'grid' },
  academics: { outline: 'business-outline', filled: 'business' },
  analytics: { outline: 'bar-chart-outline', filled: 'bar-chart' },
  settings: { outline: 'settings-outline', filled: 'settings' },
};

export default function InstitutionTabsLayout() {
  const words = useSchoolWords();
  return (
    <RoleGate role="institution">
      <Tabs
        tabBar={(props) => (
          <>
            <PreviewBanner edge="top" message={`Preview. Some ${words.schoolArea} tools aren’t available yet.`} />
            <ZuriBottomTabBar {...props} icons={ICONS} />
          </>
        )}
        screenOptions={{ headerShown: false }}
      >
        <Tabs.Screen name="index" options={{ title: 'Overview' }} />
        <Tabs.Screen name="academics" options={{ title: 'Academics' }} />
        <Tabs.Screen name="analytics" options={{ title: 'Analytics' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </RoleGate>
  );
}
