import React from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows, type IconName, type LayerProps } from '@/components/layers';

export interface MenuItem {
  icon: IconName;
  title: string;
  hint?: string;
  href?: string;
  onPress?: () => void;
}

/** A layer that is only a short list of places to go. */
export function MenuLayer({ items, children, ...layer }: { items: MenuItem[] } & LayerProps) {
  return (
    <Layer leave="back" {...layer}>
      <Rows>
        {items.map((i) => (
          <Row key={i.title} icon={i.icon} title={i.title} hint={i.hint} onPress={i.onPress ?? (() => router.push(i.href as Href))} />
        ))}
      </Rows>
      {children}
    </Layer>
  );
}
