import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Row, Rows, type IconName } from '@/components/layers';
import { SHORTCUTS_SHOWN, type ShortcutId } from '@/services/home-memory';
import { BottomSheet, haptics, makeStyles, Text, useTheme } from '@/theme';
import { formatMinutes, type BentoWeek } from '@/utils/home-bento';

export interface Shortcut {
  id: ShortcutId;
  icon: IconName;
  /** One or two short words: it sits under a small icon. */
  label: string;
  /** What it is, in the list to pick from. */
  name: string;
  onPress: () => void;
}

export interface HomeCardProps {
  week: BentoWeek;
  /** Everything that can be picked, and what is picked now. */
  shortcuts: Shortcut[];
  picked: ShortcutId[];
  onPick: (id: ShortcutId) => void;
  /** What was opened last. */
  lastOpened?: string;
  onWeek: () => void;
  onHistory: () => void;
}

const BAR = 28;

/** The week at a glance, up to seven shortcuts the student chose, and what they opened last. */
export function HomeCard({ week, shortcuts, picked, onPick, lastOpened, onWeek, onHistory }: HomeCardProps) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const [choosing, setChoosing] = useState(false);
  const most = Math.max(...week.days.map((d) => d.minutes), 1);
  const studied = week.minutes ? `${formatMinutes(week.minutes)} studied` : 'Nothing studied yet';
  const shown = picked.flatMap((id) => shortcuts.find((s) => s.id === id) ?? []);

  return (
    <>
      <View style={styles.card}>
        <Pressable onPress={onWeek} accessibilityRole="button" accessibilityLabel={`Your week, ${studied}`} accessibilityHint="Opens your whole week" style={({ pressed }) => [styles.line, pressed && styles.pressed]}>
          <View style={styles.words}>
            <View style={styles.title}>
              <Text variant="headline">Your week</Text>
              <Ionicons name="chevron-forward" size={size['icon-sm']} color={colors['text-muted']} />
            </View>
            <Text variant="footnote" color="text-muted">
              {studied}
            </Text>
          </View>
          <View style={styles.days}>
            {week.days.map((d, i) => (
              <View key={d.key} style={styles.day}>
                <View style={[styles.bar, d.minutes > 0 && styles.barOn, { height: d.minutes ? Math.max(6, Math.round((d.minutes / most) * BAR)) : 4 }]} />
                <Text variant="caption" color={i === week.days.length - 1 ? 'text' : 'text-subtle'}>
                  {d.label.charAt(0)}
                </Text>
              </View>
            ))}
          </View>
        </Pressable>

        <View style={styles.shortcuts}>
          {shown.map((s) => (
            <Tile key={s.id} icon={s.icon} label={s.label} onPress={s.onPress} />
          ))}
          <Tile icon="add" label="Change" accessibilityLabel="Choose your shortcuts" onPress={() => setChoosing(true)} quiet />
        </View>

        <Pressable
          onPress={onHistory}
          accessibilityRole="button"
          accessibilityLabel={lastOpened ? `History, last opened ${lastOpened}` : 'History'}
          style={({ pressed }) => [styles.line, pressed && styles.pressed]}
        >
          <Ionicons name="time-outline" size={size['icon-md']} color={colors['text-muted']} />
          <Text variant="subhead">History</Text>
          <Text variant="footnote" color="text-muted" numberOfLines={1} style={styles.last}>
            {lastOpened}
          </Text>
          <Ionicons name="chevron-forward" size={size['icon-sm']} color={colors['text-subtle']} />
        </Pressable>
      </View>

      <BottomSheet visible={choosing} onDismiss={() => setChoosing(false)} title="Your shortcuts">
        <Text color="text-muted">{`Pick up to ${SHORTCUTS_SHOWN}. A new one takes the place of the oldest.`}</Text>
        <Rows>
          {shortcuts.map((s) => {
            const on = picked.includes(s.id);
            return (
              <Row
                key={s.id}
                icon={s.icon}
                title={s.name}
                accessibilityLabel={on ? `${s.name}, on your card` : s.name}
                onPress={() => onPick(s.id)}
                trailing={<Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={size['icon-md']} color={on ? colors['accent-text'] : colors['text-subtle']} />}
              />
            );
          })}
        </Rows>
      </BottomSheet>
    </>
  );
}

function Tile({ icon, label, accessibilityLabel, onPress, quiet }: { icon: IconName; label: string; accessibilityLabel?: string; onPress: () => void; quiet?: boolean }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={size['icon-lg']} color={quiet ? colors['text-subtle'] : colors.text} />
      <Text variant="caption" color={quiet ? 'text-subtle' : 'text'} oneLine>
        {label}
      </Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, paddingHorizontal: t.space[4], paddingVertical: t.space[2] },
  line: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size['touch-target'], paddingVertical: t.space[2] },
  title: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  words: { flex: 1, minWidth: 0 },
  days: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[2] },
  day: { alignItems: 'center', gap: 2, minWidth: 12 },
  bar: { width: 6, borderRadius: t.radius.full, backgroundColor: t.colors.border },
  barOn: { backgroundColor: t.colors.accent },
  // Four across, like the quick actions and the phone grid; a second row starts under the first.
  shortcuts: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space[2], paddingVertical: t.space[2] },
  tile: { width: '25%', minWidth: 0, minHeight: 60, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', gap: t.space[1] },
  last: { flex: 1, minWidth: 0, textAlign: 'right' },
  pressed: { opacity: 0.6 },
}));
