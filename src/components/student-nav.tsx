import React from 'react';
import { Pressable, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Button, haptics, makeStyles, Text, useTheme } from '@/theme';
import { useGrid } from '@/components/layers/use-grid';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const ICONS: Record<string, { on: IconName; off: IconName }> = {
  index: { on: 'home', off: 'home-outline' },
  explore: { on: 'school', off: 'school-outline' },
  plan: { on: 'calendar', off: 'calendar-outline' },
  you: { on: 'person', off: 'person-outline' },
};

/** From see-through to solid, a few pixels at a time. */
const FADE = Array.from({ length: 12 }, (_, i) => (i + 1) / 13);

/** One tap and the lecture is being recorded; the class on now is picked from the timetable. */
const record = () => {
  haptics.light();
  router.push({ pathname: '/lecture-recording', params: { quick: '1' } } as unknown as Href);
};

/**
 * The student app's navigation: Home, Courses, Record, Plan, You.
 * A bar along the bottom on phones and tablets, a rail on the left on wide screens.
 * It is the same colour as the screen with no line, and what scrolls fades out above it,
 * so it reads as part of the screen. It is solid: nothing shows through.
 */
export function StudentNav({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const insets = useSafeAreaInsets();
  const { wide } = useGrid();

  const tabs = state.routes
    .map((route, index) => ({ route, focused: state.index === index, icon: ICONS[route.name] }))
    .filter((x) => x.icon)
    .map(({ route, focused, icon }) => {
      const label = descriptors[route.key]?.options.title ?? route.name;
      return (
        <Pressable
          key={route.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: focused }}
          accessibilityLabel={label}
          onPress={() => {
            const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigateToTab(route.key);
          }}
          style={({ pressed }) => [wide ? styles.railItem : styles.barItem, wide && focused && styles.railOn, pressed && styles.pressed]}
        >
          <Ionicons name={focused ? icon.on : icon.off} size={size['icon-lg']} color={focused ? colors.text : colors['text-subtle']} />
          <Text variant={wide ? 'headline' : 'caption'} oneLine={!wide} color={focused ? 'text' : 'text-subtle'}>
            {label}
          </Text>
        </Pressable>
      );
    });

  if (wide) {
    return (
      <View style={[styles.rail, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]} accessibilityRole="tablist">
        <Text variant="title-1" style={styles.brand}>
          Zuri
        </Text>
        <Button icon="mic" label="Record" accessibilityLabel="Record a lecture now" onPress={record} block />
        <View style={styles.railItems}>{tabs}</View>
      </View>
    );
  }

  const half = Math.ceil(tabs.length / 2);
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]} accessibilityRole="tablist">
      <View style={styles.fade} pointerEvents="none">
        {FADE.map((opacity) => (
          <View key={opacity} style={[styles.fadeStep, { opacity }]} />
        ))}
      </View>
      {tabs.slice(0, half)}
      <Pressable
        onPress={record}
        accessibilityRole="button"
        accessibilityLabel="Record a lecture now"
        accessibilityHint="Starts recording straight away. You can choose the course later."
        style={({ pressed }) => [styles.barItem, pressed && styles.pressed]}
      >
        <View style={styles.record}>
          <Ionicons name="mic" size={size['icon-lg']} color={colors.accent} />
        </View>
      </Pressable>
      {tabs.slice(half)}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  bar: { flexDirection: 'row', alignItems: 'center', paddingTop: t.space[2], paddingHorizontal: t.space[2], backgroundColor: t.colors.surface },
  fade: { position: 'absolute', left: 0, right: 0, bottom: '100%' },
  fadeStep: { height: 2, backgroundColor: t.colors.surface },
  barItem: { flex: 1, minWidth: 0, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
  record: { width: 56, height: 56, borderRadius: t.radius.full, backgroundColor: t.colors['surface-inverse'], alignItems: 'center', justifyContent: 'center' },
  rail: { width: 220, paddingHorizontal: t.space[4], backgroundColor: t.colors.surface },
  brand: { paddingHorizontal: t.space[3], marginBottom: t.space[5] },
  railItems: { marginTop: t.space[4], gap: t.space[1] },
  railItem: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size['control-height'], paddingHorizontal: t.space[3], borderRadius: t.radius.md },
  railOn: { backgroundColor: t.colors.tint },
  pressed: { opacity: 0.6 },
}));
