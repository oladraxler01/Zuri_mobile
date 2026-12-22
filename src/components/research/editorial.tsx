import React from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView, StatusBar } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import type { Paper } from '@/types/research';
import { lightColors, makeStyles, radius, type } from '@/theme';

/**
 * The research screens: the same paper, ink and gold as the rest of the app,
 * with serif headlines and hairline rules, a little closer to a journal.
 */
export const ED = {
  paper: lightColors.surface,
  ink: lightColors.text,
  inkSoft: lightColors['text-muted'],
  muted: lightColors['text-subtle'],
  rule: lightColors.border,
  accent: lightColors['accent-text'],
  accentSoft: lightColors.tint,
  card: lightColors['surface-raised'],
};

export function EdPage({ children, back = true, right, edges = ['top'] }: { children: React.ReactNode; back?: boolean; right?: React.ReactNode; edges?: ('top' | 'bottom')[] }) {
  const styles = useStyles();
  return (
    <SafeAreaView edges={edges} style={styles.page}>
      <StatusBar barStyle="dark-content" />
      {(back || right) && (
        <View style={styles.bar}>
          {back ? (
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/research' as Href))} hitSlop={10} accessibilityLabel="Go back">
              <Ionicons name="arrow-back" size={22} color={ED.ink} />
            </Pressable>
          ) : (
            <View />
          )}
          <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>{right}</View>
        </View>
      )}
      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        {children}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

export function Masthead({ kicker, title, dek }: { kicker?: string; title: string; dek?: string }) {
  const styles = useStyles();
  return (
    <View style={{ marginBottom: 6 }}>
      {!!kicker && <Text style={styles.kicker}>{kicker}</Text>}
      <Text style={styles.title}>{title}</Text>
      {!!dek && <Text style={styles.dek}>{dek}</Text>}
    </View>
  );
}

export function Rule({ heavy }: { heavy?: boolean }) {
  const styles = useStyles();
  return <View style={[styles.rule, heavy && styles.ruleHeavy]} />;
}

export function SectionHead({ title, action }: { title: string; action?: { label: string; onPress: () => void } }) {
  const styles = useStyles();
  return (
    <View style={styles.sectionHead}>
      <Text style={styles.section}>{title.toUpperCase()}</Text>
      {action && (
        <Pressable onPress={action.onPress} hitSlop={8}>
          <Text style={styles.sectionAction}>{action.label}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function byline(p: Paper) {
  const a = p.authors.length > 3 ? `${p.authors.slice(0, 3).join(', ')} et al.` : p.authors.join(', ');
  return [a || 'Unknown author', p.venue, p.year].filter(Boolean).join(' · ');
}

/** A paper in a list: serif title, byline, citations, open-access mark. */
export function PaperRow({
  paper,
  onPress,
  right,
  showAbstract,
}: {
  paper: Paper;
  onPress?: () => void;
  right?: React.ReactNode;
  showAbstract?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress ?? (() => router.push(`/scholar/paper/${paper.id}` as Href))}
      style={({ pressed }) => [styles.paperRow, pressed && { opacity: 0.75 }]}
      accessibilityRole="button"
      accessibilityLabel={`${paper.title}. ${byline(paper)}`}
    >
      <View style={{ flex: 1 }}>
        <Text style={styles.paperTitle}>{paper.title}</Text>
        <Text style={styles.paperBy} numberOfLines={2}>
          {byline(paper)}
        </Text>
        {showAbstract && !!paper.abstract && (
          <Text style={styles.paperAbs} numberOfLines={3}>
            {paper.abstract}
          </Text>
        )}
        <View style={styles.paperMeta}>
          <Text style={styles.metaText}>Cited by {paper.citedBy.toLocaleString()}</Text>
          {!!paper.oaUrl && (
            <View style={styles.oa}>
              <Ionicons name="lock-open-outline" size={11} color={ED.accent} />
              <Text style={styles.oaText}>Open access</Text>
            </View>
          )}
        </View>
      </View>
      {right}
    </Pressable>
  );
}

export const edStyles = StyleSheet.create({
  body: { ...type.callout, color: ED.inkSoft },
  serifBody: { fontFamily: 'SourceSerif4_400Regular', fontSize: 17, lineHeight: 27, color: ED.ink },
  muted: { ...type.footnote, color: ED.muted },
  input: {
    height: 48,
    borderBottomWidth: 1.5,
    borderBottomColor: ED.ink,
    fontFamily: 'SourceSerif4_400Regular',
    fontSize: 18,
    color: ED.ink,
    paddingHorizontal: 2,
  },
  btn: { height: 52, borderRadius: radius.md, backgroundColor: ED.ink, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 18 },
  btnText: { ...type.headline, color: lightColors['on-primary'] },
  btnGhost: { height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: ED.ink, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 18 },
  btnGhostText: { ...type.headline, color: ED.ink },
  tag: { borderWidth: 1, borderColor: ED.rule, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm },
  tagOn: { backgroundColor: ED.ink, borderColor: ED.ink },
  tagText: { ...type.caption, color: ED.ink },
});

const useStyles = makeStyles((t) => ({
  page: { flex: 1, backgroundColor: ED.paper },
  bar: { height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: t.space[5] },
  scroll: { paddingHorizontal: t.space[6], paddingBottom: 120, maxWidth: 760, width: '100%', alignSelf: 'center', gap: t.space[4] },
  kicker: { ...t.type.eyebrow, color: ED.accent, marginBottom: t.space[2] },
  title: { ...t.type.display, color: ED.ink },
  dek: { fontFamily: 'SourceSerif4_400Regular', fontSize: 17, lineHeight: 25, color: ED.inkSoft, marginTop: t.space[2] },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: ED.rule },
  ruleHeavy: { height: 2, backgroundColor: ED.ink },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: t.space[3] },
  section: { ...t.type.eyebrow, color: ED.ink },
  sectionAction: { ...t.type.caption, color: ED.accent },
  paperRow: { flexDirection: 'row', gap: t.space[3], paddingVertical: t.space[4], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: ED.rule },
  paperTitle: { fontFamily: 'SourceSerif4_600SemiBold', fontSize: 18, lineHeight: 24, color: ED.ink },
  paperBy: { ...t.type.footnote, color: ED.inkSoft, marginTop: t.space[1] },
  paperAbs: { fontFamily: 'SourceSerif4_400Regular', fontSize: 14, lineHeight: 21, color: ED.inkSoft, marginTop: t.space[2] },
  paperMeta: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], marginTop: t.space[2] },
  metaText: { ...t.type.caption, color: ED.muted },
  oa: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  oaText: { ...t.type.caption, color: ED.accent },
}));
