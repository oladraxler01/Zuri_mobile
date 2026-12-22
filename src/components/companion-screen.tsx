import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { makeStyles, Text, useTheme } from '@/theme';

/** Frame shared by the "Zuri checks in" screens: back arrow, eyebrow, title. */
export function CompanionScreen({ eyebrow, title, subtitle, children }: { eyebrow: string; title: string; subtitle?: string; children: React.ReactNode }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as Href))}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View>
          <Text style={styles.eyebrow}>{eyebrow}</Text>
          <Text style={styles.title} accessibilityRole="header">{title}</Text>
          {!!subtitle && <Text style={styles.sub}>{subtitle}</Text>}
        </View>
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: { height: 52, justifyContent: 'center', paddingHorizontal: t.space[5] },
  scroll: { padding: t.space[5], paddingBottom: t.space[12], gap: t.space[4] },
  eyebrow: { ...t.type.eyebrow, color: t.colors['accent-text'] },
  title: { ...t.type['title-1'], color: t.colors.text, marginTop: t.space[1] },
  sub: { ...t.type.callout, color: t.colors['text-muted'], marginTop: t.space[1] },
}));
