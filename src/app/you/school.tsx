import React, { useEffect } from 'react';
import { MenuLayer, type MenuItem } from '@/components/menu-layer';
import { atSecondary, refreshAccess, useAccess } from '@/services/access-api';

export default function YourSchoolScreen() {
  const access = useAccess();
  useEffect(() => {
    if (!access) refreshAccess().catch(() => {});
  }, [access]);

  const items: MenuItem[] = [{ icon: 'person-outline', title: 'Academic profile', href: '/profile/academic' }];
  // Only secondary schools send report cards.
  if (atSecondary(access, 'student')) items.push({ icon: 'ribbon-outline', title: 'Report cards', href: '/profile/results' });
  items.push({ icon: 'business-outline', title: 'Connected university', href: '/settings/university' });
  return <MenuLayer leaveTo="/(tabs)/you" title="Your school" items={items} />;
}
