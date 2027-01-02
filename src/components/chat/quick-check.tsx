import React from 'react';
import { Pressable, View } from 'react-native';
import { TextLink } from '@/components/layers';
import type { LessonCheck } from '@/services/teaching';
import { haptics, makeStyles, Text } from '@/theme';

/** One quick question before Zuri explains, so it knows where to start. Skipping is always one tap. */
export function QuickCheck({ check, onPick }: { check: LessonCheck; onPick: (choice: number | null) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.wrap} accessibilityLiveRegion="polite">
      <Text variant="footnote" color="text-subtle">
        Before I explain, a quick one. A guess is fine.
      </Text>
      <Text variant="headline">{check.question}</Text>
      <View style={styles.options}>
        {check.options.map((option, i) => (
          <Pressable
            key={`${i}-${option}`}
            onPress={() => {
              haptics.light();
              onPick(i);
            }}
            accessibilityRole="button"
            accessibilityLabel={option}
            style={({ pressed }) => [styles.option, pressed && styles.pressed]}
          >
            <Text>{option}</Text>
          </Pressable>
        ))}
      </View>
      <TextLink label="Just explain it" onPress={() => onPick(null)} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: { gap: t.space[3] },
  options: { gap: t.space[2] },
  option: { minHeight: 48, justifyContent: 'center', paddingHorizontal: t.space[4], paddingVertical: t.space[3], borderRadius: t.radius.md, borderWidth: 1, borderColor: t.colors['border-strong'] },
  pressed: { backgroundColor: t.colors.tint },
}));
