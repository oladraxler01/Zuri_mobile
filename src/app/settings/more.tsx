import React from 'react';
import { UpdateCheck } from '@/components/app-update';
import { MenuLayer } from '@/components/menu-layer';
import { buildDescription } from '@/constants/build';
import { Text } from '@/theme';

export default function MoreSettingsScreen() {
  return (
    <MenuLayer
      leaveTo="/settings"
      title="More settings"
      items={[
        { icon: 'book-outline', title: 'Study preferences', href: '/settings/study' },
        { icon: 'contrast-outline', title: 'Light or dark', href: '/settings/appearance' },
        { icon: 'help-circle-outline', title: 'Help', href: '/settings/help' },
        { icon: 'flash-outline', title: 'Replay the tutorial', href: '/tutorial' },
      ]}
    >
      <UpdateCheck />
      <Text variant="footnote" color="text-muted">
        {buildDescription()}
      </Text>
    </MenuLayer>
  );
}
