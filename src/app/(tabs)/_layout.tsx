import React, { useState } from 'react';
import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { ZuriBottomTabBar } from '@/components/zuri-bottom-tab-bar';
import { RoleGate } from '@/components/role-gate';
import { AssistantFab } from '@/components/assistant/assistant-fab';
import { RecordFab } from '@/components/record-fab';
import { Tutorial } from '@/components/tutorial/tutorial';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const { colors } = useTheme();
  const [barHeight, setBarHeight] = useState(76);
  return (
    <RoleGate role="student">
    <View style={{ flex: 1 }}>
    <Tabs
      tabBar={(props) => <ZuriBottomTabBar {...props} onHeight={setBarHeight} />}
      screenOptions={{
        headerShown: false,
        // No black flash while a tab draws for the first time (BUG-011).
        sceneStyle: { backgroundColor: colors.surface },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: 'Courses',
        }}
      />
      <Tabs.Screen
        name="plan"
        options={{
          title: 'Plan',
        }}
      />
      <Tabs.Screen
        name="research"
        options={{
          title: 'Research',
        }}
      />
      <Tabs.Screen
        name="you"
        options={{
          title: 'You',
        }}
      />
    </Tabs>
    <RecordFab bottom={barHeight + 14} />
    <AssistantFab bottom={barHeight + 14} />
    <Tutorial role="student" />
    </View>
    </RoleGate>
  );
}
