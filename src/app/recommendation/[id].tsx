import React, { useEffect } from 'react';
import { View, Text, Pressable, ScrollView, StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useFeed } from '@/context/feed-context';
import { StateView } from '@/components/states/state-view';
import { makeStyles, useTheme } from '@/theme';

const KIND_LABEL: Record<string, string> = {
  gap: 'CONCEPT TO REVISIT',
  exam: 'EXAM PREPARATION',
  deadline: 'DEADLINE',
  'study-today': 'TODAY’S STUDY',
};

/** One recommendation: why it's suggested, what to do, and quick actions. */
export default function RecommendationScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { items, markRead, dismiss, snooze } = useFeed();
  const item = items.find((i) => i.id === id);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as Href));

  useEffect(() => {
    if (item) markRead(item.id);
  }, [item?.id]);

  if (!item || !item.recommendation) {
    return (
      <SafeAreaView style={[styles.container, { justifyContent: 'center' }]}>
        <StateView
          icon="checkmark-done-outline"
          tone="success"
          title="Nothing to do here"
          message="This suggestion was completed, dismissed, or no longer applies."
          primary={{ label: 'Go back', onPress: goBack }}
        />
      </SafeAreaView>
    );
  }
  const r = item.recommendation;

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <Pressable onPress={goBack} hitSlop={10} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.icon}>
          <Ionicons name={item.icon} size={26} color={colors['accent-text']} />
        </View>
        <Text style={styles.eyebrow}>{KIND_LABEL[item.kind] ?? 'RECOMMENDATION'}</Text>
        <Text style={styles.title}>{item.title}</Text>
        <Text style={styles.body}>{item.body}</Text>

        <Text style={styles.section}>Why you’re seeing this</Text>
        <Text style={styles.body}>{r.why}</Text>

        <Text style={styles.section}>What to do</Text>
        <View style={styles.card}>
          {r.steps.map((s, i) => (
            <View key={s} style={[styles.step, i > 0 && styles.stepBorder]}>
              <Text style={styles.stepNum}>{i + 1}</Text>
              <Text style={styles.stepText}>{s}</Text>
            </View>
          ))}
        </View>

        <View style={{ gap: 10, marginTop: 20 }}>
          {r.actions.map((a, i) => (
            <Pressable
              key={a.label}
              style={({ pressed }) => [i === 0 ? styles.primary : styles.secondary, pressed && { opacity: 0.88 }]}
              onPress={() => router.push(a.href as Href)}
            >
              <Text style={i === 0 ? styles.primaryText : styles.secondaryText}>{a.label}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.later}>
          <Pressable
            onPress={() => {
              snooze(item.id);
              goBack();
            }}
            hitSlop={8}
          >
            <Text style={styles.laterText}>Remind me tomorrow</Text>
          </Pressable>
          <Text style={styles.sep}>·</Text>
          <Pressable
            onPress={() => {
              dismiss(item.id);
              goBack();
            }}
            hitSlop={8}
          >
            <Text style={styles.laterText}>Dismiss</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: { height: 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: t.space[5] },
  scroll: { padding: t.space[5], paddingTop: t.space[1], paddingBottom: t.space[12], maxWidth: 600, width: '100%', alignSelf: 'center' },
  icon: { width: 56, height: 56, borderRadius: t.radius.md, backgroundColor: t.colors.tint, alignItems: 'center', justifyContent: 'center', marginBottom: t.space[4] },
  eyebrow: { ...t.type.eyebrow, color: t.colors['accent-text'] },
  title: { ...t.type['title-1'], color: t.colors.text, marginTop: t.space[1], marginBottom: t.space[2] },
  body: { ...t.type.callout, color: t.colors['text-muted'] },
  section: { ...t.type['title-2'], color: t.colors.text, marginTop: t.space[6], marginBottom: t.space[2] },
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, paddingHorizontal: t.space[4] , boxShadow: t.shadows.card },
  step: { flexDirection: 'row', gap: t.space[3], paddingVertical: t.space[3] },
  stepBorder: { borderTopWidth: 1, borderTopColor: t.colors.border },
  stepNum: { ...t.type['title-2'], color: t.colors['accent-text'], width: 18 },
  stepText: { ...t.type.callout, flex: 1, color: t.colors.text },
  primary: { height: 52, borderRadius: t.radius.md, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center' },
  primaryText: { ...t.type.subhead, color: t.colors['on-primary'] },
  secondary: { height: 52, borderRadius: t.radius.lg, alignItems: 'center', justifyContent: 'center', backgroundColor: t.colors['surface-raised'] , boxShadow: t.shadows.card },
  secondaryText: { ...t.type.subhead, color: t.colors.text },
  later: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: t.space[3], marginTop: t.space[5] },
  laterText: { ...t.type.caption, color: t.colors['text-subtle'] },
  sep: { color: t.colors['text-subtle'] },
}));
