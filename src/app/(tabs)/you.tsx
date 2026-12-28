import React from 'react';
import { router, type Href } from 'expo-router';
import { TextLink } from '@/components/layers';
import { MenuLayer } from '@/components/menu-layer';
import { useAcademic } from '@/context/academic-context';
import { Text } from '@/theme';
import { levelLabel } from '@/utils/study-year';

/** You: five places. Settings are behind the gear. */
export default function YouScreen() {
  const { state } = useAcademic();
  return (
    <MenuLayer
      leave={undefined}
      bottomEdge={false}
      title={state.studentName || 'You'}
      actions={[{ icon: 'settings-outline', label: 'Settings', onPress: () => router.push('/settings' as Href) }]}
      items={[
        { icon: 'stats-chart-outline', title: 'Your progress', hint: 'What’s strong and what needs work', href: '/you/progress' },
        { icon: 'people-outline', title: 'Study with others', hint: 'People, groups and shared items', href: '/you/others' },
        { icon: 'school-outline', title: 'Your school', hint: [state.department, state.level && levelLabel(state.level, state.university)].filter(Boolean).join(', ') || 'Department, level and records', href: '/you/school' },
        { icon: 'search-outline', title: 'Research', hint: 'Papers and projects', href: '/research' },
        { icon: 'diamond-outline', title: 'Your plan', hint: 'Free or Plus, and what you’ve used', href: '/billing' },
      ]}
    >
      {!state.studentName && <TextLink label="Add your name" onPress={() => router.push('/profile/academic' as Href)} />}
    </MenuLayer>
  );
}
