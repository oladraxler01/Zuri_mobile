import React from 'react';
import { MenuLayer } from '@/components/menu-layer';
import { useClassmates } from '@/hooks/use-classmates';

export default function StudyWithOthersScreen() {
  const classmates = useClassmates();
  return (
    <MenuLayer
      leaveTo="/(tabs)/you"
      title="Study with others"
      items={[
        ...(classmates ? [{ icon: 'hand-left-outline' as const, title: 'Ask classmates', href: '/classmates' }] : []),
        { icon: 'people-outline', title: 'People', href: '/people' },
        { icon: 'school-outline', title: 'Course groups', href: '/groups' },
        { icon: 'library-outline', title: 'Shared with you', href: '/library' },
      ]}
    />
  );
}
