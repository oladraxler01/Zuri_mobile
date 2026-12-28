import React from 'react';
import { Ionicons } from '@expo/vector-icons';
import { Row, Rows } from '@/components/layers';
import { BottomSheet, Text, useTheme } from '@/theme';

/** One setting, a few answers. Tapping one saves it and closes. */
export function PickSheet<K extends string | number>({
  visible,
  title,
  note,
  options,
  value,
  onPick,
  onDismiss,
}: {
  visible: boolean;
  title: string;
  note?: string;
  options: { key: K; label: string }[];
  value: K;
  onPick: (k: K) => void;
  onDismiss: () => void;
}) {
  const { colors, size } = useTheme();
  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title={title}>
      {!!note && <Text color="text-muted">{note}</Text>}
      <Rows>
        {options.map((o) => (
          <Row
            key={String(o.key)}
            title={o.label}
            accessibilityLabel={o.key === value ? `${o.label}, chosen` : o.label}
            trailing={o.key === value ? <Ionicons name="checkmark" size={size['icon-md']} color={colors['accent-text']} /> : <></>}
            onPress={() => {
              onPick(o.key);
              onDismiss();
            }}
          />
        ))}
      </Rows>
    </BottomSheet>
  );
}
