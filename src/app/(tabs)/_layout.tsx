import React from 'react';
import { Tabs } from 'expo-router';
import { StudentNav } from '@/components/student-nav';
import { RoleGate } from '@/components/role-gate';
import { TutorialWhenDue } from '@/components/tutorial/tutorial';
import { useGrid } from '@/components/layers/use-grid';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const { wide } = useGrid();
  return (
    <RoleGate role="student">
      <Tabs
        tabBar={(props) => <StudentNav {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarPosition: wide ? 'left' : 'bottom',
          // No black flash while a tab draws for the first time (BUG-011).
          sceneStyle: { backgroundColor: colors.surface },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="explore" options={{ title: 'Courses' }} />
        <Tabs.Screen name="plan" options={{ title: 'Plan' }} />
        <Tabs.Screen name="you" options={{ title: 'You' }} />
      </Tabs>
      <TutorialWhenDue />
    </RoleGate>
  );
}
