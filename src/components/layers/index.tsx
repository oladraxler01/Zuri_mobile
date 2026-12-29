import React, { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { ForestLayer, haptics, makeStyles, Text, useTheme } from '@/theme';
import { LAYER_WIDTH, useGrid } from './use-grid';

/**
 * Zuri's screens are layers: each one shows a single thing, and the detail behind it
 * opens as the next layer (another screen, or a BottomSheet for "Learn more").
 *
 * Rules every screen gets by using these parts:
 * - one main button, at the bottom, within reach of a thumb;
 * - plain rows with a hairline, not boxes inside boxes;
 * - titles wrap and are never cut; nothing has a fixed width;
 * - margins and widths come from the grid (use-grid.ts).
 */

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export interface LayerAction {
  icon: IconName;
  label: string;
  onPress: () => void;
  /** Shows a gold dot, e.g. unread notifications. */
  dot?: boolean;
}

export interface LayerProps {
  /** Back arrow, a close cross, or nothing (tabs). */
  leave?: 'back' | 'close';
  onLeave?: () => void;
  /** Where leaving goes when nothing is behind this screen (opened from a link). */
  leaveTo?: string;
  /** Small words beside the arrow, e.g. the course this belongs to. */
  label?: string;
  /** Icons on the header row, for a layer with no title row actions. */
  headerActions?: LayerAction[];
  title?: string;
  actions?: LayerAction[];
  /** Anything else that belongs beside the title. */
  right?: React.ReactNode;
  /** "2 of 4": drawn as a bar under the header. */
  step?: { at: number; of: number };
  /** `forest`: the dark, full-screen layer for one idea at a time. */
  tone?: 'surface' | 'forest';
  /** Centre the content, for screens that say one thing. */
  focus?: boolean;
  /** The main button and at most two quieter ones. */
  footer?: React.ReactNode;
  onRefresh?: () => Promise<unknown>;
  /** false on tabs: the tab bar covers the bottom edge. */
  bottomEdge?: boolean;
  children?: React.ReactNode;
}

export function Layer(props: LayerProps) {
  return props.tone === 'forest' ? (
    <ForestLayer>
      <LayerBody {...props} />
    </ForestLayer>
  ) : (
    <LayerBody {...props} />
  );
}

let left = 0;
export function leaveLayer(to = '/') {
  // A second tap on Close while the screen is still sliding away would close the one under it too.
  if (Date.now() - left < 400) return;
  left = Date.now();
  if (router.canGoBack()) router.back();
  else router.replace(to as Href);
}

function LayerBody({
  leave,
  onLeave,
  leaveTo,
  label,
  headerActions,
  title,
  actions,
  right,
  step,
  focus,
  footer,
  onRefresh,
  bottomEdge = true,
  children,
}: LayerProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const grid = useGrid();
  const [refreshing, setRefreshing] = useState(false);
  const column: ViewStyle = { width: '100%', maxWidth: (bottomEdge ? LAYER_WIDTH : grid.content) + grid.margin * 2, alignSelf: 'center', paddingHorizontal: grid.margin };

  return (
    <SafeAreaView edges={bottomEdge ? ['top', 'bottom'] : ['top']} style={styles.screen}>
      {(leave || headerActions?.length) && <LayerHeader leave={leave} onLeave={onLeave} leaveTo={leaveTo} label={label} headerActions={headerActions} />}
      {step && (
        <View style={column}>
          <StepBar {...step} />
        </View>
      )}
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, focus && styles.scrollFocus]}
        refreshControl={
          onRefresh ? (
            <RefreshControl
              refreshing={refreshing}
              tintColor={colors.text}
              onRefresh={() => {
                setRefreshing(true);
                onRefresh()
                  .catch(() => {}) // the screen shows its own error
                  .finally(() => setRefreshing(false));
              }}
            />
          ) : undefined
        }
      >
        <View style={[styles.body, column]}>
          {title !== undefined && <TitleRow title={title} actions={actions} right={right} />}
          {children}
        </View>
      </KeyboardAwareScrollView>
      {footer ? <View style={[styles.footer, column]}>{footer}</View> : null}
    </SafeAreaView>
  );
}

/** The bar at the top: how to leave, where you are. For screens that scroll in their own way. */
export function LayerHeader({ leave, onLeave, leaveTo, label, headerActions }: Pick<LayerProps, 'leave' | 'onLeave' | 'leaveTo' | 'label' | 'headerActions'>) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <View style={styles.header}>
      {leave && (
        <Pressable onPress={onLeave ?? (() => leaveLayer(leaveTo))} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={leave === 'close' ? 'Close' : 'Go back'}>
          <Ionicons name={leave === 'close' ? 'close' : 'arrow-back'} size={size['icon-lg']} color={colors.text} />
        </Pressable>
      )}
      <Text variant="callout" color="text-muted" style={styles.grow} numberOfLines={1}>
        {label}
      </Text>
      {headerActions?.map((a) => <IconAction key={a.label} {...a} />)}
    </View>
  );
}

function IconAction({ icon, label, onPress, dot }: LayerAction) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <Pressable onPress={onPress} style={styles.iconBtn} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={size['icon-lg']} color={colors.text} />
      {dot && <View style={styles.dot} />}
    </Pressable>
  );
}

export function TitleRow({ title, actions, right }: { title: string; actions?: LayerAction[]; right?: React.ReactNode }) {
  const styles = useStyles();
  return (
    <View style={styles.titleRow}>
      <Text variant="title-1" accessibilityRole="header" style={styles.grow}>
        {title}
      </Text>
      {actions?.map((a) => <IconAction key={a.label} {...a} />)}
      {right}
    </View>
  );
}

/** How far through: one segment per step. */
export function StepBar({ at, of }: { at: number; of: number }) {
  const styles = useStyles();
  return (
    <View style={styles.steps} accessible accessibilityRole="progressbar" accessibilityLabel={`${at} of ${of}`} accessibilityValue={{ min: 0, max: of, now: at }}>
      {Array.from({ length: of }, (_, i) => (
        <View key={i} style={[styles.step, i < at && styles.stepOn]} />
      ))}
    </View>
  );
}

/** Rows one under another, divided by hairlines. */
export function Rows({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={style}>{children}</View>;
}

export interface RowProps {
  icon?: IconName;
  title: string;
  /** One short line. If it needs two, it belongs in the next layer. */
  hint?: string;
  hintTone?: 'text-muted' | 'danger' | 'warning' | 'success';
  onPress?: () => void;
  trailing?: React.ReactNode;
  accessibilityLabel?: string;
}

export function Row({ icon, title, hint, hintTone = 'text-muted', onPress, trailing, accessibilityLabel }: RowProps) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const label = accessibilityLabel ?? [title, hint].filter(Boolean).join(', ');
  const body = (
    <>
      {icon && <Ionicons name={icon} size={size['icon-lg']} color={colors.text} />}
      <View style={styles.rowWords}>
        <Text>{title}</Text>
        {!!hint && (
          <Text variant="footnote" color={hintTone}>
            {hint}
          </Text>
        )}
      </View>
      {trailing ?? (onPress ? <Ionicons name="chevron-forward" size={size['icon-sm']} color={colors['text-subtle']} /> : null)}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {body}
    </Pressable>
  ) : (
    <View style={styles.row} accessible={!trailing} accessibilityLabel={trailing ? undefined : label}>
      {body}
    </View>
  );
}

/** Four at most, always the first thing on Home. */
export function QuickActions({ items }: { items: { icon: IconName; label: string; onPress: () => void }[] }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <View style={styles.quick}>
      {items.map((q) => (
        <Pressable
          key={q.label}
          onPress={() => {
            haptics.light();
            q.onPress();
          }}
          accessibilityRole="button"
          accessibilityLabel={q.label}
          style={({ pressed }) => [styles.quickItem, pressed && styles.pressed]}
        >
          <View style={styles.quickIcon}>
            <Ionicons name={q.icon} size={size['icon-lg']} color={colors['on-tint']} />
          </View>
          <Text variant="caption" oneLine>
            {q.label}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

/** A quiet way to the next layer: "Learn more", "See your week". */
export function TextLink({ label, onPress, tone = 'accent-text', center }: { label: string; onPress: () => void; tone?: 'accent-text' | 'text-muted' | 'danger'; center?: boolean }) {
  const styles = useStyles();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.link, center && styles.linkCenter, pressed && styles.pressed]}>
      <Text variant="subhead" color={tone} style={center && styles.center}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Two or three words to switch between, never more than fits without scrolling. */
export function TextTabs<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  const styles = useStyles();
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => onChange(o.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={[styles.tab, on && styles.tabOn]}>
            <Text variant="headline" color={on ? 'text' : 'text-subtle'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** The one statement a focus layer makes. */
export function Statement({ children }: { children: React.ReactNode }) {
  return (
    <Text variant="display" accessibilityRole="header">
      {children}
    </Text>
  );
}

/** One number and what it is. One per screen. */
export function OneNumber({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel={`${value} ${label}`}>
      <Text variant="display" style={styles.number} adjustsFontSizeToFit numberOfLines={1}>
        {value}
      </Text>
      <Text color="text-muted">{label}</Text>
    </View>
  );
}

/** The round mark on empty, finished and failed layers. */
export function Mark({ icon, tone = 'calm' }: { icon: IconName; tone?: 'calm' | 'problem' }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const bad = tone === 'problem';
  return (
    <View style={[styles.mark, bad && { backgroundColor: colors['danger-container'] }]}>
      <Ionicons name={icon} size={32} color={bad ? colors.danger : colors['on-tint']} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.surface },
  header: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], paddingHorizontal: t.space[2], minHeight: 52 },
  grow: { flex: 1, minWidth: 0 },
  iconBtn: { width: t.size['touch-target'], height: t.size['touch-target'], alignItems: 'center', justifyContent: 'center' },
  dot: { position: 'absolute', top: 11, right: 12, width: 9, height: 9, borderRadius: t.radius.full, backgroundColor: t.colors.accent, borderWidth: 1.5, borderColor: t.colors.surface },
  steps: { flexDirection: 'row', gap: t.space[2], paddingTop: t.space[1], paddingBottom: t.space[2] },
  step: { flex: 1, height: 4, borderRadius: t.radius.full, backgroundColor: t.colors.border },
  stepOn: { backgroundColor: t.colors['accent-text'] },
  scroll: { flexGrow: 1 },
  scrollFocus: { justifyContent: 'center' },
  body: { gap: t.space[4], paddingTop: t.space[4], paddingBottom: t.space[8] },
  footer: { gap: t.space[2], paddingTop: t.space[2], paddingBottom: t.space[4] },
  titleRow: { flexDirection: 'row', alignItems: 'center', minHeight: t.size['touch-target'] },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[4],
    minHeight: 60,
    paddingVertical: t.space[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: t.colors.border,
  },
  rowWords: { flex: 1, minWidth: 0, gap: 2 },
  pressed: { opacity: 0.6 },
  quick: { flexDirection: 'row', gap: t.space[2], maxWidth: 480 },
  quickItem: { flex: 1, minWidth: 0, alignItems: 'center', gap: t.space[2] },
  quickIcon: { width: 60, height: 60, borderRadius: t.radius.full, backgroundColor: t.colors.tint, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center' },
  link: { minHeight: t.size['touch-target'], justifyContent: 'center', alignSelf: 'flex-start' },
  linkCenter: { alignSelf: 'center', paddingHorizontal: t.space[4] },
  tabs: { flexDirection: 'row', gap: t.space[6], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.border },
  tab: { minHeight: t.size['touch-target'], justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: 'transparent' },
  tabOn: { borderBottomColor: t.colors.text },
  number: { fontSize: 64, lineHeight: 72, letterSpacing: -1.9 },
  mark: { width: 72, height: 72, borderRadius: t.radius.full, backgroundColor: t.colors.tint, alignItems: 'center', justifyContent: 'center' },
}));
