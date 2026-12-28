import React from 'react';
import { Switch } from 'react-native';
import { Row, type IconName } from '@/components/layers';
import { useTheme } from '@/theme';

/** A row that is simply on or off. */
export function SwitchRow({ icon, title, hint, value, onChange }: { icon?: IconName; title: string; hint?: string; value: boolean; onChange: (on: boolean) => void }) {
  const { colors } = useTheme();
  // The browser colours an "on" thumb with its own prop, and teal without it.
  const webThumb = { activeThumbColor: colors['surface-raised'] };
  return (
    <Row
      icon={icon}
      title={title}
      hint={hint}
      trailing={
        <Switch
          value={value}
          onValueChange={onChange}
          trackColor={{ false: colors['border-strong'], true: colors['accent-text'] }}
          thumbColor={colors['surface-raised']}
          {...webThumb}
          accessibilityLabel={title}
        />
      }
    />
  );
}
