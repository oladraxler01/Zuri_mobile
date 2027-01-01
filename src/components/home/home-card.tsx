import React, { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { guideTarget, type Measurable } from '@/components/guide/guide-store';
import type { IconName } from '@/components/layers';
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
  onWeek: () => void;
}

const BAR = 28;

/** The week at a glance, and up to four quick actions the student chose. */
export function HomeCard({ week, shortcuts, picked, onPick, onWeek }: HomeCardProps) {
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
            <Tile key={s.id} id={s.id} icon={s.icon} label={s.label} onPress={s.onPress} />
          ))}
        </View>

        <Pressable onPress={() => setChoosing(true)} accessibilityRole="button" accessibilityLabel="Change your quick actions" style={({ pressed }) => [styles.change, pressed && styles.pressed]}>
          <Text variant="footnote" color="text-muted">
            {shown.length ? 'Change' : 'Choose your quick actions'}
          </Text>
        </Pressable>
      </View>

      <BottomSheet visible={choosing} onDismiss={() => setChoosing(false)} title="Your quick actions" primary={{ label: 'Done', onPress: () => setChoosing(false) }}>
        <Text color="text-muted">{`Pick up to ${SHORTCUTS_SHOWN}. A new one replaces the oldest.`}</Text>
        <View style={styles.choices}>
          {shortcuts.map((s) => (
            <Choice key={s.id} icon={s.icon} label={s.label} name={s.name} on={picked.includes(s.id)} onPress={() => onPick(s.id)} />
          ))}
        </View>
      </BottomSheet>
    </>
  );
}

function Tile({ id, icon, label, onPress }: { id: string; icon: IconName; label: string; onPress: () => void }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const ref = useRef<Measurable>(null);
  const latest = useRef(onPress);
  useEffect(() => {
    latest.current = onPress;
  });
  // Where the guide finds it.
  useEffect(() => {
    if (ref.current) guideTarget(id, { view: ref.current, press: () => latest.current() });
    return () => guideTarget(id, null);
  }, [id]);
  return (
    <Pressable
      ref={ref}
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={size['icon-lg']} color={colors.text} />
      <Text variant="caption" oneLine>
        {label}
      </Text>
    </Pressable>
  );
}

function Choice({ icon, label, name, on, onPress }: { icon: IconName; label: string; name: string; on: boolean; onPress: () => void }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <Pressable
      onPress={() => {
        haptics.light();
        onPress();
      }}
      accessibilityRole="checkbox"
      accessibilityLabel={name}
      accessibilityState={{ checked: on }}
      style={({ pressed }) => [styles.choice, pressed && styles.pressed]}
    >
      <View style={[styles.choiceIcon, on && styles.choiceOn]}>
        <Ionicons name={icon} size={size['icon-lg']} color={on ? colors['on-tint'] : colors['text-muted']} />
        {on && (
          <View style={styles.tick}>
            <Ionicons name="checkmark-circle" size={size['icon-md']} color={colors.text} />
          </View>
        )}
      </View>
      <Text variant="caption" oneLine>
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
  shortcuts: { flexDirection: 'row', paddingTop: t.space[2] },
  tile: { flex: 1, minWidth: 0, minHeight: 60, paddingHorizontal: 2, alignItems: 'center', justifyContent: 'center', gap: t.space[1] },
  change: { minHeight: t.size['touch-target'], alignItems: 'center', justifyContent: 'center' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', rowGap: t.space[5] },
  choice: { width: '25%', minWidth: 0, alignItems: 'center', gap: t.space[2] },
  choiceIcon: { width: 56, height: 56, borderRadius: t.radius.full, borderWidth: 1, borderColor: t.colors.border, alignItems: 'center', justifyContent: 'center' },
  choiceOn: { backgroundColor: t.colors.tint, borderColor: t.colors.tint },
  tick: { position: 'absolute', top: -4, right: -4, borderRadius: t.radius.full, backgroundColor: t.colors['surface-raised'] },
  pressed: { opacity: 0.6 },
}));
