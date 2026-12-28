import React, { useEffect, useMemo, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme-provider';
import { Text } from '../text';
import { Button, type ButtonVariant } from './button';

export interface SheetAction {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
}

export interface BottomSheetProps {
  visible: boolean;
  /** Called on drag-down, scrim tap or system back, when `dismissible`. */
  onDismiss: () => void;
  title: string;
  children?: React.ReactNode;
  primary?: SheetAction;
  secondary?: SheetAction;
  /** false for consent and destructive confirmations: they need an explicit choice. */
  dismissible?: boolean;
}

const OFFSCREEN = 600;
const DISMISS_DISTANCE = 96;

/**
 * Modal choices, confirmations and short forms (recording consent, add
 * course, stop recording, filters). Anything longer than a screen is a
 * pushed screen instead.
 */
export function BottomSheet({
  visible,
  onDismiss,
  title,
  children,
  primary,
  secondary,
  dismissible = true,
}: BottomSheetProps) {
  const { colors, radius, space, shadows } = useTheme();
  const insets = useSafeAreaInsets();
  // On a wide screen a sheet is a dialog in the middle, not a strip along the bottom.
  const { width, height } = useWindowDimensions();
  const dialog = width >= 900;
  const [reduceMotion, setReduceMotion] = useState(false);
  // Animated values live in state (created once) rather than refs, so render never reads a ref.
  const [progress] = useState(() => new Animated.Value(visible ? 1 : 0)); // 0 hidden → 1 shown
  const [drag] = useState(() => new Animated.Value(0));

  // An open sheet is always drawn. A closing one stays until its animation has finished.
  const [gone, setGone] = useState(!visible);
  if (visible && gone) setGone(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    if (visible) drag.setValue(0);
    const move = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: visible ? 300 : 220,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    // Reopened before it finished closing: the old animation must not take the sheet away.
    let current = true;
    move.start(({ finished }) => {
      if (current && finished && !visible) setGone(true);
    });
    return () => {
      current = false;
    };
  }, [visible, drag, progress]);

  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, g) => dismissible && g.dy > 6 && Math.abs(g.dy) > Math.abs(g.dx),
        onPanResponderMove: (_, g) => drag.setValue(Math.max(0, g.dy)),
        onPanResponderRelease: (_, g) => {
          if (g.dy > DISMISS_DISTANCE || g.vy > 1.2) {
            onDismiss();
          } else {
            Animated.spring(drag, { toValue: 0, useNativeDriver: true }).start();
          }
        },
      }),
    [dismissible, onDismiss, drag],
  );

  if (!visible && gone) return null;

  // Under Reduce Motion the sheet cross-fades instead of sliding.
  const translateY = reduceMotion
    ? drag
    : Animated.add(progress.interpolate({ inputRange: [0, 1], outputRange: [OFFSCREEN, 0] }), drag);

  return (
    <Modal
      visible
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={() => {
        if (dismissible) onDismiss();
      }}
    >
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: progress }]}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => dismissible && onDismiss()}
          accessibilityRole="button"
          accessibilityLabel="Close"
          disabled={!dismissible}
        />
      </Animated.View>
      <KeyboardAvoidingView behavior="padding" style={[styles.anchor, dialog && styles.anchorDialog]} pointerEvents="box-none">
        <Animated.View
          accessibilityViewIsModal
          style={{
            backgroundColor: colors['surface-raised'],
            borderTopLeftRadius: radius.xl,
            borderTopRightRadius: radius.xl,
            borderBottomLeftRadius: dialog ? radius.xl : 0,
            borderBottomRightRadius: dialog ? radius.xl : 0,
            width: '100%',
            maxWidth: dialog ? 480 : undefined,
            maxHeight: height * 0.88,
            paddingHorizontal: space[5],
            paddingTop: space[3],
            paddingBottom: Math.max(insets.bottom, space[4]),
            gap: space[4],
            boxShadow: shadows.sheet,
            opacity: reduceMotion ? progress : 1,
            transform: [{ translateY }],
          }}
        >
          <View {...pan.panHandlers} style={{ alignItems: 'center', gap: space[4] }}>
            <View
              style={{ width: 36, height: 4, borderRadius: radius.full, backgroundColor: colors['border-strong'] }}
            />
            <Text variant="title-2" accessibilityRole="header" style={{ alignSelf: 'stretch' }}>
              {title}
            </Text>
          </View>
          {children ? (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={{ gap: space[4] }}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {children}
            </ScrollView>
          ) : null}
          {primary || secondary ? (
            <View style={{ gap: space[2] }}>
              {primary ? <Button block variant={primary.variant ?? 'primary'} {...primary} /> : null}
              {secondary ? <Button block variant={secondary.variant ?? 'secondary'} {...secondary} /> : null}
            </View>
          ) : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  anchor: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  anchorDialog: { justifyContent: 'center', alignItems: 'center' },
  // Shrinks before the title and buttons do, so they always stay on screen.
  scroll: { flexGrow: 0, flexShrink: 1 },
});
