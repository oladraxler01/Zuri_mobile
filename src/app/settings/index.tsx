import React, { useEffect, useState } from 'react';
import { router, type Href } from 'expo-router';
import { MenuLayer, type MenuItem } from '@/components/menu-layer';
import { TextLink } from '@/components/layers';
import { FEATURES } from '@/constants/features';
import { useSession } from '@/context/session-context';
import { getMyGuardians } from '@/services/parent-api';

/** Settings: the five that matter. The rest are in More settings. */
export default function SettingsHome() {
  const { user } = useSession();
  const userId = user?.id;
  const [followed, setFollowed] = useState(false);
  // While Zuri is for students only, new links to parents are off. Someone who already
  // follows this student must still be visible to them, and removable.
  useEffect(() => {
    if (!userId || !FEATURES.studentOnlyLaunch) return;
    let live = true;
    getMyGuardians()
      .then((list) => live && setFollowed(list.length > 0))
      .catch(() => {}); // offline: the row comes back next time
    return () => {
      live = false;
    };
  }, [userId]);

  const items: MenuItem[] = [
    { icon: 'person-outline', title: 'Account', href: '/settings/account' },
    { icon: 'notifications-outline', title: 'Reminders', href: '/settings/notifications' },
    { icon: 'mic-outline', title: 'Recording', href: '/settings/recording' },
    { icon: 'sparkles-outline', title: 'How Zuri answers', href: '/settings/ai' },
    { icon: 'lock-closed-outline', title: 'Privacy', href: '/settings/privacy' },
  ];
  if (followed || !FEATURES.studentOnlyLaunch) items.push({ icon: 'heart-outline', title: 'Who can follow you', href: '/profile/parents' });
  if (!FEATURES.studentOnlyLaunch) items.push({ icon: 'swap-horizontal-outline', title: 'Switch account', href: '/accounts' });

  return (
    <MenuLayer leaveTo="/(tabs)/you" title="Settings" items={items}>
      <TextLink label="More settings" onPress={() => router.push('/settings/more' as Href)} />
    </MenuLayer>
  );
}
