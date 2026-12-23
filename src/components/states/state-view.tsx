import React from 'react';
import { View, Text, Pressable, Linking, Platform, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { IoniconName } from '@/types/lecture';
import { makeStyles, useTheme, type ColorName } from '@/theme';

/**
 * One building block for every empty, error, permission and status screen,
 * so they all look and behave the same across the app.
 */

type Tone = 'neutral' | 'amber' | 'error' | 'success';

const TONES: Record<Tone, { bg: ColorName; fg: ColorName }> = {
  neutral: { bg: 'surface-sunken', fg: 'text-muted' },
  amber: { bg: 'tint', fg: 'on-tint' },
  error: { bg: 'danger-container', fg: 'danger' },
  success: { bg: 'success-container', fg: 'success' },
};

export interface StateAction {
  label: string;
  onPress: () => void;
  icon?: IoniconName;
}

interface StateViewProps {
  icon: IoniconName;
  title: string;
  message?: string;
  tone?: Tone;
  primary?: StateAction;
  secondary?: StateAction;
  /** compact = inline inside a list/section instead of filling the screen */
  compact?: boolean;
  style?: ViewStyle;
  children?: React.ReactNode;
}

export function StateView({
  icon,
  title,
  message,
  tone = 'neutral',
  primary,
  secondary,
  compact,
  style,
  children,
}: StateViewProps) {
  const styles = useStyles();
  const { colors } = useTheme();
  const t = TONES[tone];
  return (
    <View style={[styles.wrap, compact ? styles.compact : styles.full, style]} accessibilityRole="summary">
      <View style={[styles.icon, compact && styles.iconCompact, { backgroundColor: colors[t.bg] }]}>
        <Ionicons name={icon} size={compact ? 22 : 30} color={colors[t.fg]} />
      </View>
      <Text style={[styles.title, compact && styles.titleCompact]}>{title}</Text>
      {!!message && <Text style={styles.message}>{message}</Text>}
      {children}
      {primary && (
        <Pressable
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
          onPress={primary.onPress}
          accessibilityRole="button"
        >
          {primary.icon && <Ionicons name={primary.icon} size={18} color={colors['on-primary']} />}
          <Text style={styles.primaryText}>{primary.label}</Text>
        </Pressable>
      )}
      {secondary && (
        <Pressable
          style={({ pressed }) => [styles.secondary, pressed && styles.pressed]}
          onPress={secondary.onPress}
          accessibilityRole="button"
        >
          {secondary.icon && <Ionicons name={secondary.icon} size={18} color={colors.text} />}
          <Text style={styles.secondaryText}>{secondary.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

// ─── Presets ──────────────────────────────────────────────────────

export function EmptyState(props: Omit<StateViewProps, 'tone'> & { tone?: Tone }) {
  return <StateView tone="amber" {...props} />;
}

export function ErrorState({
  kind = 'server',
  message,
  onRetry,
  compact,
}: {
  kind?: 'network' | 'server';
  message?: string;
  onRetry?: () => void;
  compact?: boolean;
}) {
  const network = kind === 'network';
  return (
    <StateView
      tone="error"
      compact={compact}
      icon={network ? 'cloud-offline-outline' : 'warning-outline'}
      title={network ? 'You’re offline' : 'Something went wrong'}
      message={
        message ??
        (network
          ? 'Check your Wi-Fi or mobile data. Anything you save is kept on your phone until you’re back online.'
          : 'We couldn’t load this right now. Please try again in a moment.')
      }
      primary={onRetry ? { label: 'Try again', onPress: onRetry, icon: 'refresh' } : undefined}
    />
  );
}

/** Ask for a permission, or explain how to turn it back on in settings. */
export function PermissionState({
  icon,
  title,
  message,
  deniedMessage,
  denied,
  allowLabel,
  onAllow,
  onSkip,
  skipLabel = 'Not now',
  points,
}: {
  icon: IoniconName;
  title: string;
  message: string;
  deniedMessage: string;
  denied: boolean;
  allowLabel: string;
  onAllow: () => void;
  onSkip?: () => void;
  skipLabel?: string;
  points?: { icon: IoniconName; text: string }[];
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const openSettings = () => Linking.openSettings().catch(() => {});
  return (
    <StateView
      tone={denied ? 'error' : 'amber'}
      icon={icon}
      title={denied ? 'Permission is turned off' : title}
      message={
        denied
          ? Platform.OS === 'web'
            ? `${deniedMessage} Allow it in your browser’s site settings, then reload.`
            : deniedMessage
          : message
      }
      primary={
        denied
          ? Platform.OS === 'web'
            ? undefined
            : { label: 'Open settings', onPress: openSettings, icon: 'settings-outline' }
          : { label: allowLabel, onPress: onAllow }
      }
      secondary={onSkip ? { label: skipLabel, onPress: onSkip } : undefined}
    >
      {points && (
        <View style={styles.points}>
          {points.map((p) => (
            <View key={p.text} style={styles.point}>
              <Ionicons name={p.icon} size={18} color={colors['text-muted']} />
              <Text style={styles.pointText}>{p.text}</Text>
            </View>
          ))}
        </View>
      )}
    </StateView>
  );
}

const useStyles = makeStyles((t) => ({
  wrap: {
    alignItems: 'center',
    alignSelf: 'center',
    width: '100%',
    maxWidth: 440,
  },
  full: {
    paddingHorizontal: t.space[6],
    paddingVertical: 40,
  },
  compact: {
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[6],
  },
  icon: {
    width: 72,
    height: 72,
    borderRadius: t.radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space[5],
  },
  iconCompact: {
    width: 52,
    height: 52,
    borderRadius: t.radius.full,
    marginBottom: t.space[3],
  },
  title: { ...t.type['title-1'],
    color: t.colors.text,
    textAlign: 'center',
    marginBottom: t.space[2],
  },
  titleCompact: { ...t.type['title-2'],
  },
  message: { ...t.type.callout,
    color: t.colors['text-muted'],
    textAlign: 'center',
    marginBottom: t.space[5],
  },
  points: {
    alignSelf: 'stretch',
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2],
    marginBottom: t.space[5],
   boxShadow: t.shadows.card },
  point: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[3],
    paddingVertical: t.space[2],
  },
  pointText: { ...t.type.subhead,
    flex: 1,
    color: t.colors.text,
  },
  primary: {
    alignSelf: 'stretch',
    height: 54,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[3],
    marginBottom: t.space[3],
  },
  primaryText: { ...t.type.subhead,
    color: t.colors['on-primary'],
  },
  secondary: {
    alignSelf: 'stretch',
    height: 54,
    borderRadius: t.radius.full,
    borderWidth: 1,
    borderColor: t.colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: t.space[3],
  },
  secondaryText: { ...t.type.subhead,
    color: t.colors.text,
  },
  pressed: {
    opacity: 0.88,
    transform: [{ scale: 0.99 }],
  },
}));
