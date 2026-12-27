import React from 'react';
import { View } from 'react-native';
import { Chip, makeStyles, Text } from '@/theme';

/** One short question with a few answers to tap. The chips wrap; they never scroll sideways. */
export function Choices<K extends string | null>({ label, options, value, onChange }: { label?: string; options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.group}>
      {!!label && (
        <Text variant="footnote" color="text-muted">
          {label}
        </Text>
      )}
      <View style={styles.chips} accessibilityRole="radiogroup">
        {options.map((o) => (
          <Chip key={String(o.key)} label={o.label} role="radio" selected={o.key === value} onPress={() => onChange(o.key)} />
        ))}
      </View>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  group: { gap: t.space[2] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
}));
