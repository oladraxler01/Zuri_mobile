import React from 'react';
import { MenuLayer } from '@/components/menu-layer';
import { useAcademic } from '@/context/academic-context';
import { useHomeData } from '@/hooks/use-home-data';

export default function YourProgressScreen() {
  const { state } = useAcademic();
  const { streak } = useHomeData().data.week;
  return (
    <MenuLayer
      leaveTo="/(tabs)/you"
      title="Your progress"
      items={[
        { icon: 'checkmark-circle-outline', title: 'What I know', hint: 'Topic by topic', href: '/study/mastery' },
        { icon: 'time-outline', title: 'Study history', hint: streak > 0 ? `${streak} ${streak === 1 ? 'day' : 'days'} in a row` : 'What you studied and when', href: '/study/history' },
        { icon: 'sparkles-outline', title: 'Today with Zuri', hint: 'One question a day', href: '/companion' },
        { icon: 'calendar-outline', title: 'My goals', hint: state.preferences.targetGpa, href: '/profile/goals' },
      ]}
    />
  );
}
