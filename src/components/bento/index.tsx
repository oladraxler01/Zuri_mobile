import React, { useState } from 'react';
import { Pressable, RefreshControl, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import Animated, { FadeInDown, ReduceMotion } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { router, type Href } from 'expo-router';
import { Text, makeStyles, useTheme } from '@/theme';

/**
 * The Bento look of the student home, for every other screen: a serif title
 * with a gold dot, then tiles. At most one dark tile (`inverse`) per screen,
 * for the thing that matters most now.
 */

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

const STAGGER_MS = 40;
const FADE_MS = 250;

export function enter(i: number) {
  return FadeInDown.delay(i * STAGGER_MS).duration(FADE_MS).reduceMotion(ReduceMotion.System);
}

export function BentoScreen({
  eyebrow,
  title,
  subtitle,
  back,
  backTo = '/',
  right,
  onRefresh,
  edges = ['top'],
  maxWidth = 720,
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
  maxWidth?: number;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = () => {
    setRefreshing(true);
    onRefresh?.()
      .catch(() => {}) // the screen shows its own error
      .finally(() => setRefreshing(false));
  };
  return (
    <SafeAreaView edges={edges} style={styles.screen}>
      <KeyboardAwareScrollView
        bottomOffset={24}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.scroll, { maxWidth }]}
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.text} /> : undefined}
      >
        {back && (
          <Pressable
            onPress={() => (router.canGoBack() ? router.back() : router.replace(backTo as Href))}
            style={styles.back}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={size['icon-lg']} color={colors.text} />
          </Pressable>
        )}
        <Animated.View entering={enter(0)} style={styles.head}>
          <View style={{ flex: 1 }}>
            {!!eyebrow && eyebrow.toLowerCase() !== title.toLowerCase() && (
              <Text variant="eyebrow" color="accent-text">
                {eyebrow.toUpperCase()}
              </Text>
            )}
            <Text variant={back ? 'title-1' : 'display'} accessibilityRole="header" style={styles.title}>
              {title}
              <Text variant={back ? 'title-1' : 'display'} color="accent-text">
                .
              </Text>
            </Text>
            {!!subtitle && (
              <Text variant="callout" color="text-muted" style={styles.title}>
                {subtitle}
              </Text>
            )}
          </View>
          {right}
        </Animated.View>
        {children}
      </KeyboardAwareScrollView>
    </SafeAreaView>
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
      <Text variant="eyebrow" color={on}>
        {label.toUpperCase()}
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
          <Text variant="eyebrow" color="text-subtle" accessibilityRole="header" style={{ flex: 1 }}>
            {title?.toUpperCase()}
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
      {icon && <IconWell name={icon} />}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="subhead" numberOfLines={2}>
          {title}
        </Text>
        {!!meta && (
          <Text variant="caption" color="text-subtle" numberOfLines={2}>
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
  screen: { flex: 1, backgroundColor: t.colors.surface },
  scroll: {
    paddingHorizontal: t.space[5],
    paddingTop: t.space[2],
    paddingBottom: t.space[12] * 2,
    gap: t.space[3],
    width: '100%',
    alignSelf: 'center',
  },
  back: { width: t.size['touch-target'], height: t.size['touch-target'], justifyContent: 'center' },
  head: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space[2], marginBottom: t.space[1] },
  title: { marginTop: t.space[1] },
  pair: { flexDirection: 'row', gap: t.space[3] },
  half: { flex: 1, minWidth: 0 },
  fill: { flexGrow: 1 },
  tile: { flexGrow: 1, borderRadius: t.radius.lg, padding: t.space[4], gap: t.space[2], overflow: 'hidden' },
  tileRaised:
    t.scheme === 'dark'
      ? { backgroundColor: t.colors['surface-raised'], borderWidth: StyleSheet.hairlineWidth, borderColor: t.colors.border }
      : { backgroundColor: t.colors['surface-raised'], boxShadow: t.shadows.card },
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
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size['touch-target'], paddingVertical: t.space[1] },
}));
