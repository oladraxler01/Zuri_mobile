import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { IoniconName } from '@/types/lecture';
import { makeStyles, useTheme } from '@/theme';

/** Selectable pill used for filters and pickers. */
export function Chip({
  label,
  on,
  onPress,
  icon,
}: {
  label: string;
  on: boolean;
  onPress: () => void;
  icon?: IoniconName;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, on && styles.on]}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
    >
      {icon && <Ionicons name={icon} size={16} color={on ? colors['on-primary'] : colors.text} />}
      <Text style={[styles.text, on && { color: colors['on-primary'] }]}>{label}</Text>
    </Pressable>
  );
}

/** Small segmented control (2–4 options). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value: T;
  onChange: (key: T) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <View style={styles.segment} accessibilityRole="tablist">
      {options.map((o) => (
        <Pressable
          key={o.key}
          onPress={() => onChange(o.key)}
          style={[styles.segItem, value === o.key && styles.segOn]}
          accessibilityRole="tab"
          accessibilityState={{ selected: value === o.key }}
        >
          <Text style={[styles.segText, value === o.key && { color: colors.text }]}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.full,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2],
    backgroundColor: t.colors['surface-raised'],
  },
  on: { backgroundColor: t.colors.primary },
  text: { ...t.type.subhead, color: t.colors.text },
  segment: {
    flexDirection: 'row',
    backgroundColor: t.colors['surface-sunken'],
    borderRadius: t.radius.lg,
    padding: t.space[1],
  },
  segItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: t.space[2],
    borderRadius: t.radius.md,
  },
  segOn: {
    backgroundColor: t.colors['surface-raised'],
    boxShadow: t.shadows.card,
  },
  segText: { ...t.type.subhead, color: t.colors['text-subtle'] },
}));
