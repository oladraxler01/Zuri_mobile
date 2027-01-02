import React from 'react';
import { router, type Href } from 'expo-router';
import { UpdateCheck } from '@/components/app-update';
import { replayGuide } from '@/components/guide/guide-store';
import { Row } from '@/components/layers';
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
        { icon: 'flash-outline', title: 'Try Zuri with a sample class', href: '/tutorial' },
      ]}
    >
      <Row
        icon="navigate-outline"
        title="Replay the guide"
        hint="Shows you what to press first"
        onPress={() => {
          replayGuide();
          router.dismissTo('/(tabs)' as Href);
        }}
      />
      <UpdateCheck />
      <Text variant="footnote" color="text-muted">
        {buildDescription()}
      </Text>
    </MenuLayer>
  );
}
