import React, { useState } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BentoScreen, NumberTile, Tile, TileRow } from '@/components/bento';
import { Chip, makeStyles, Text, useTheme } from '@/theme';
import type { IoniconName } from '@/types/lecture';

/**
 * Building blocks for list and dashboard screens, in the Bento look of the
 * student home (components/bento): a serif title, soft tiles, icon wells.
 * Charts follow one rule set: a single hue, thin rounded marks, recessive
 * axes, the value on tap, and an accessibility label per mark.
 */

// ─── Layout ───────────────────────────────────────────────────────

export function ScreenShell({
  eyebrow,
  title,
  right,
  back,
  children,
  edges = ['top'],
}: {
  eyebrow?: string;
  title: string;
  right?: React.ReactNode;
  back?: boolean;
  children: React.ReactNode;
  edges?: ('top' | 'bottom')[];
}) {
  return (
    <BentoScreen eyebrow={eyebrow} title={title} right={right} back={back} edges={edges} maxWidth={1120}>
      {children}
    </BentoScreen>
  );
}

/** Lays children out side by side when they fit (each at least `min` wide), else one under another. */
export function Grid({ children, min = 300 }: { children: React.ReactNode; min?: number }) {
  const styles = useStyles();
  return (
    <View style={styles.grid}>
      {React.Children.toArray(children)
        .filter(Boolean)
        .map((child, i) => (
          <View key={i} style={{ flexGrow: 1, flexShrink: 1, flexBasis: min, minWidth: Math.min(min, 140) }}>
            {child}
          </View>
        ))}
    </View>
  );
}

export function Panel({
  title,
  subtitle,
  action,
  children,
  style,
}: {
  title?: string;
  subtitle?: string;
  action?: { label: string; onPress: () => void };
  children: React.ReactNode;
  style?: ViewStyle;
}) {
  const styles = useStyles();
  return (
    <Tile style={style}>
      {(title || action) && (
        <View style={styles.panelHead}>
          <View style={{ flex: 1 }}>
            {!!title && (
              <Text variant="headline" accessibilityRole="header">
                {title}
              </Text>
            )}
            {!!subtitle && (
              <Text variant="footnote" color="text-muted" style={styles.panelSub}>
                {subtitle}
              </Text>
            )}
          </View>
          {action && (
            <Pressable onPress={action.onPress} hitSlop={14} accessibilityRole="button">
              <Text variant="subhead" color="accent-text">
                {action.label}
              </Text>
            </Pressable>
          )}
        </View>
      )}
      {/* One child, so a screen's own spacing inside the panel is its own business. */}
      <View>{children}</View>
    </Tile>
  );
}

/** A short honest note, e.g. what Zuri can't show yet. */
export function InfoNote({ text }: { text: string }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <View style={styles.note}>
      <Ionicons name="information-circle-outline" size={size['icon-md']} color={colors['on-tint']} />
      <Text variant="footnote" color="on-tint" style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

// ─── Numbers ──────────────────────────────────────────────────────

export function StatTile({
  label,
  value,
  delta,
}: {
  label: string;
  value: string;
  /** e.g. { text: '+4 pts vs last week', up: true } */
  delta?: { text: string; up: boolean };
  icon?: IoniconName;
}) {
  return <NumberTile label={label} value={value} note={delta ? `${delta.up ? '↑' : '↓'} ${delta.text}` : undefined} />;
}

export type Status = 'good' | 'warning' | 'critical';
const STATUS = {
  good: { chip: 'success', label: 'Healthy' },
  warning: { chip: 'warning', label: 'Watch' },
  critical: { chip: 'danger', label: 'Action needed' },
} as const;

/** Status always shows icon + words, never colour alone. */
export function StatusBadge({ status, label }: { status: Status; label?: string }) {
  return <Chip status={STATUS[status].chip} label={label ?? STATUS[status].label} />;
}

// ─── Charts ───────────────────────────────────────────────────────

/**
 * Vertical bar chart for one series (e.g. a weekly measure).
 * Tap a bar to read its value; `highlight` darkens one bar (e.g. this week).
 */
export function BarChart({
  data,
  format = (v) => String(v),
  height = 140,
  highlight,
  max,
  label,
}: {
  data: { label: string; value: number }[];
  format?: (v: number) => string;
  height?: number;
  highlight?: number;
  max?: number;
  /** what the chart shows, for screen readers */
  label: string;
}) {
  const styles = useStyles();
  const [active, setActive] = useState<number | null>(null);
  const top = max ?? Math.max(...data.map((d) => d.value), 1);
  const shown = active ?? highlight ?? data.length - 1;

  return (
    <View accessibilityLabel={label}>
      <View style={styles.readout}>
        <Text variant="title-2">{format(data[shown]?.value ?? 0)}</Text>
        <Text variant="footnote" color="text-subtle">
          {data[shown]?.label}
        </Text>
      </View>
      <View style={[styles.plot, { height }]}>
        {[0.5, 1].map((g) => (
          <View key={g} style={[styles.gridline, { bottom: g * (height - 4) }]} />
        ))}
        <View style={styles.bars}>
          {data.map((d, i) => (
            <Pressable
              key={d.label + i}
              style={styles.barHit}
              onPress={() => setActive(i)}
              accessibilityRole="button"
              accessibilityLabel={`${d.label}: ${format(d.value)}`}
            >
              <View style={[styles.bar, { height: Math.max(4, (d.value / top) * (height - 4)) }, i === shown && styles.barOn]} />
            </Pressable>
          ))}
        </View>
      </View>
      <View style={styles.xLabels}>
        {data.map((d, i) => (
          <Text key={d.label + i} variant="caption" color={i === shown ? 'text' : 'text-subtle'} style={styles.xLabel} numberOfLines={1}>
            {d.label}
          </Text>
        ))}
      </View>
    </View>
  );
}

/**
 * Horizontal bars with the label and value as text (no legend needed).
 * Values under `warnBelow` get a status badge so they're not colour-only.
 */
export function HBarList({
  rows,
  max = 100,
  format = (v) => `${v}%`,
  warnBelow,
  onPressRow,
}: {
  rows: { label: string; value: number; sub?: string }[];
  max?: number;
  format?: (v: number) => string;
  warnBelow?: number;
  onPressRow?: (index: number) => void;
}) {
  const styles = useStyles();
  return (
    <View style={styles.hList}>
      {rows.map((r, i) => {
        const low = warnBelow !== undefined && r.value < warnBelow;
        const label = `${r.label}: ${format(r.value)}${low ? ', needs attention' : ''}`;
        const body = (
          <>
            <View style={styles.hRowTop}>
              <Text variant="subhead" style={{ flex: 1 }} numberOfLines={1}>
                {r.label}
              </Text>
              {low && <StatusBadge status="warning" label="Low" />}
              <Text variant="subhead">{format(r.value)}</Text>
            </View>
            <View style={styles.hTrack}>
              <View style={[styles.hFill, { width: `${Math.min(100, (r.value / max) * 100)}%` }]} />
            </View>
            {!!r.sub && (
              <Text variant="caption" color="text-subtle" style={styles.hSub}>
                {r.sub}
              </Text>
            )}
          </>
        );
        return onPressRow ? (
          <Pressable key={r.label + i} onPress={() => onPressRow(i)} accessibilityRole="button" accessibilityLabel={label}>
            {body}
          </Pressable>
        ) : (
          <View key={r.label + i} accessible accessibilityLabel={label}>
            {body}
          </View>
        );
      })}
    </View>
  );
}

/** One row in a list, with an icon well and an arrow when it opens something. */
export function ListRow({
  icon,
  title,
  subtitle,
  right,
  onPress,
}: {
  icon?: IoniconName;
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
  onPress?: () => void;
}) {
  return <TileRow icon={icon} title={title} meta={subtitle} trailing={right} onPress={onPress} />;
}

/** Space between rows. Bento tiles separate rows with air, not lines. */
export function Divider() {
  const { space } = useTheme();
  return <View style={{ height: space[1] }} />;
}

const useStyles = makeStyles((t) => ({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  panelHead: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[3], marginBottom: t.space[1] },
  panelSub: { marginTop: 2 },
  note: { flexDirection: 'row', gap: t.space[3], backgroundColor: t.colors.tint, borderRadius: t.radius.md, padding: t.space[3] },
  readout: { flexDirection: 'row', alignItems: 'baseline', gap: t.space[2], marginBottom: t.space[2] },
  plot: { justifyContent: 'flex-end' },
  gridline: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: t.colors.border },
  bars: { flexDirection: 'row', alignItems: 'flex-end', height: '100%', gap: 2 },
  barHit: { flex: 1, height: '100%', justifyContent: 'flex-end', alignItems: 'center' },
  bar: { width: '70%', maxWidth: 28, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: t.colors.tint },
  barOn: { backgroundColor: t.colors.primary },
  xLabels: { flexDirection: 'row', gap: 2, marginTop: t.space[2] },
  xLabel: { flex: 1, textAlign: 'center' },
  hList: { gap: t.space[4] },
  hRowTop: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], marginBottom: t.space[2] },
  hTrack: { height: t.space[2], borderRadius: t.radius.full, backgroundColor: t.colors['surface-sunken'], overflow: 'hidden' },
  hFill: { height: '100%', borderRadius: t.radius.full, backgroundColor: t.colors.primary },
  hSub: { marginTop: t.space[1] },
}));
