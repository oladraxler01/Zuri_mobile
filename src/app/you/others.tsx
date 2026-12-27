import React from 'react';
import { MenuLayer } from '@/components/menu-layer';

export default function StudyWithOthersScreen() {
  return (
    <MenuLayer
      leaveTo="/(tabs)/you"
      title="Study with others"
      items={[
        { icon: 'people-outline', title: 'People', href: '/people' },
        { icon: 'school-outline', title: 'Course groups', href: '/groups' },
        { icon: 'library-outline', title: 'Shared with you', href: '/library' },
      ]}
    />
  );
}
