import React from 'react';
import { Switch } from 'react-native';
import { Row, type IconName } from '@/components/layers';
import { useTheme } from '@/theme';

/** A row that is simply on or off. */
export function SwitchRow({ icon, title, hint, value, onChange }: { icon?: IconName; title: string; hint?: string; value: boolean; onChange: (on: boolean) => void }) {
  const { colors } = useTheme();
  return (
    <Row
      icon={icon}
      title={title}
      hint={hint}
      trailing={<Switch value={value} onValueChange={onChange} trackColor={{ false: colors.border, true: colors['accent-text'] }} accessibilityLabel={title} />}
    />
  );
}
