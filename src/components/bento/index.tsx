import React from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { Layer } from '@/components/layers';
import { Text, makeStyles, useTheme } from '@/theme';

/**
 * Sections for list screens, drawn flat in the layered look (components/layers):
 * no box around a plain section, a hairline between rows. At most one dark
 * section (`inverse`) per screen, for the thing that matters most now.
 */

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

const STAGGER_MS = 40;
const FADE_MS = 250;

export function enter(i: number) {
  return FadeInDown.delay(i * STAGGER_MS).duration(FADE_MS).reduceMotion(ReduceMotion.System);
}

/** "SETTINGS" → "Settings"; "CSC 201" stays as it is. */
const quiet = (s: string) => (/\d/.test(s) || s !== s.toUpperCase() ? s : s.charAt(0) + s.slice(1).toLowerCase());

/** The page under most lists: a Layer (components/layers) with these screens' own props. */
export function BentoScreen({
  eyebrow,
  title,
  subtitle,
  back,
  backTo,
  right,
  onRefresh,
  edges = ['top'],
  children,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  back?: boolean;
  /** Where Back goes when nothing is behind this screen (opened from a link or a notification). */
  backTo?: string;
  right?: React.ReactNode;
  onRefresh?: () => Promise<unknown>;
  edges?: ('top' | 'bottom')[];
  children: React.ReactNode;
}) {
  const label = eyebrow && eyebrow.toLowerCase() !== title.toLowerCase() ? quiet(eyebrow) : undefined;
  return (
    <Layer leave={back ? 'back' : undefined} leaveTo={backTo} label={back ? label : undefined} title={title} right={right} onRefresh={onRefresh} bottomEdge={edges.includes('bottom')}>
      {!back && !!label && <Text color="text-muted">{label}</Text>}
      {!!subtitle && <Text color="text-muted">{subtitle}</Text>}
      {children}
    </Layer>
  );
}

export function Tile({
  index = 1,
  tone = 'raised',
  style,
  onPress,
  accessibilityLabel,
  children,
}: {
  /** Place in the entrance order. */
  index?: number;
  tone?: 'raised' | 'inverse' | 'tint';
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const toneStyle = tone === 'inverse' ? styles.tileInverse : tone === 'tint' ? styles.tileTint : styles.tileRaised;
  return (
    <Animated.View entering={enter(index)} style={style}>
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabel}
          style={({ pressed }) => [styles.tile, toneStyle, pressed && styles.pressed]}
        >
          {children}
        </Pressable>
      ) : (
        <View accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel} style={[styles.tile, toneStyle]}>
          {children}
        </View>
      )}
    </Animated.View>
  );
}

/** Tiles side by side; one alone fills the row. */
export function Pair({ children }: { children: React.ReactNode }) {
  const styles = useStyles();
  const shown = React.Children.toArray(children).filter(Boolean);
  if (!shown.length) return null;
  return (
    <View style={styles.pair}>
      {shown.map((c, i) => (
        <View key={i} style={styles.half}>
          {c}
        </View>
      ))}
    </View>
  );
}

export function IconWell({ name }: { name: IconName }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <View style={styles.iconWell}>
      <Ionicons name={name} size={size['icon-md']} color={colors['on-tint']} />
    </View>
  );
}

/** One number and what it is. */
export function NumberTile({
  index,
  label,
  value,
  note,
  tone = 'raised',
  onPress,
}: {
  index?: number;
  label: string;
  value: string;
  note?: string;
  tone?: 'raised' | 'tint';
  onPress?: () => void;
}) {
  const on = tone === 'tint' ? 'on-tint' : 'text-subtle';
  const styles = useStyles();
  return (
    <Tile index={index} tone={tone} style={styles.fill} onPress={onPress} accessibilityLabel={[`${label}: ${value}`, note].filter(Boolean).join(', ')}>
      <Text variant="footnote" color={on}>
        {label}
      </Text>
      <Text variant="stat" color={tone === 'tint' ? 'on-tint' : 'text'}>
        {value}
      </Text>
      {!!note && (
        <Text variant="footnote" color={tone === 'tint' ? 'on-tint' : 'text-muted'}>
          {note}
        </Text>
      )}
    </Tile>
  );
}

/** A tile with a heading and rows in it. */
export function ListTile({
  index,
  title,
  note,
  action,
  children,
}: {
  index?: number;
  title?: string;
  note?: string;
  action?: { label: string; onPress: () => void; accessibilityLabel?: string };
  children: React.ReactNode;
}) {
  const styles = useStyles();
  return (
    <Tile index={index}>
      {(title || action) && (
        <View style={styles.secHead}>
          <Text variant="headline" accessibilityRole="header" style={{ flex: 1 }}>
            {title}
          </Text>
          {action && (
            <Pressable onPress={action.onPress} hitSlop={14} accessibilityRole="button" accessibilityLabel={action.accessibilityLabel ?? action.label}>
              <Text variant="subhead" color="accent-text">
                {action.label}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {!!note && (
        <Text variant="footnote" color="text-muted">
          {note}
        </Text>
      )}
      {children}
    </Tile>
  );
}

/** A row inside a ListTile: icon well, two lines, and a chip or an arrow. */
export function TileRow({
  icon,
  title,
  meta,
  trailing,
  onPress,
  accessibilityLabel,
}: {
  icon?: IconName;
  title: string;
  meta?: string;
  trailing?: React.ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const label = accessibilityLabel ?? [title, meta].filter(Boolean).join(', ');
  const body = (
    <>
      {icon && <Ionicons name={icon} size={size['icon-lg']} color={colors.text} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text>
          {title}
        </Text>
        {!!meta && (
          <Text variant="footnote" color="text-muted">
            {meta}
          </Text>
        )}
      </View>
      {trailing ? <View>{trailing}</View> : onPress ? <Ionicons name="chevron-forward" size={size['icon-sm']} color={colors['text-subtle']} /> : null}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]} accessibilityRole="button" accessibilityLabel={label}>
      {body}
    </Pressable>
  ) : (
    <View style={styles.row}>{body}</View>
  );
}

const useStyles = makeStyles((t) => ({
  pair: { flexDirection: 'row', gap: t.space[3] },
  half: { flex: 1, minWidth: 0 },
  fill: { flexGrow: 1 },
  tile: { flexGrow: 1, borderRadius: t.radius.lg, padding: t.space[4], gap: t.space[2], overflow: 'hidden' },
  // A plain section has no box: space and hairlines do the work.
  tileRaised: { paddingHorizontal: 0, paddingVertical: t.space[2], borderRadius: 0 },
  tileInverse: { backgroundColor: t.colors['surface-inverse'] },
  tileTint: { backgroundColor: t.colors.tint },
  pressed: { opacity: 0.88 },
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: t.radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: t.colors.tint,
  },
  secHead: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[4],
    minHeight: 60,
    paddingVertical: t.space[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: t.colors.border,
  },
}));
