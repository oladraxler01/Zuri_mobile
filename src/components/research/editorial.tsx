import React from 'react';
import { View, Text, Pressable, StyleSheet, ScrollView } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import type { Paper } from '@/types/research';
import { makeStyles, radius, space, type, useTheme } from '@/theme';

/**
 * The research screens: the same paper, ink and gold as the rest of the app,
 * with serif headlines and hairline rules, a little closer to a journal.
 */
export function EdPage({ children, back = true, right, edges = ['top'] }: { children: React.ReactNode; back?: boolean; right?: React.ReactNode; edges?: ('top' | 'bottom')[] }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <SafeAreaView edges={edges} style={styles.page}>
      {(back || right) && (
        <View style={styles.bar}>
          {back ? (
            <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/research' as Href))} hitSlop={10} accessibilityLabel="Go back">
              <Ionicons name="arrow-back" size={22} color={colors.text} />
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
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={{ marginBottom: 6 }}>
      {!!kicker && <Text style={styles.kicker}>{kicker}</Text>}
      <Text style={styles.title} accessibilityRole="header">
        {title}
        <Text style={{ color: colors['accent-text'] }}>.</Text>
      </Text>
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
  const { colors } = useTheme();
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
              <Ionicons name="lock-open-outline" size={11} color={colors['accent-text']} />
              <Text style={styles.oaText}>Open access</Text>
            </View>
          )}
        </View>
      </View>
      {right}
    </Pressable>
  );
}

export const useEdStyles = makeStyles((t) => ({
  body: { ...type.callout, color: t.colors['text-muted'] },
  serifBody: { fontFamily: 'SourceSerif4_400Regular', fontSize: 17, lineHeight: 27, color: t.colors.text },
  muted: { ...type.footnote, color: t.colors['text-subtle'] },
  input: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: t.colors['border-strong'],
    backgroundColor: t.colors['surface-raised'],
    ...type.body,
    color: t.colors.text,
    paddingHorizontal: space['4'],
  },
  btn: { height: 52, borderRadius: radius.md, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 18 },
  btnText: { ...type.headline, color: t.colors['on-primary'] },
  btnGhost: { height: 52, borderRadius: radius.md, borderWidth: 1, borderColor: t.colors.text, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 18 },
  btnGhostText: { ...type.headline, color: t.colors.text },
  tag: { borderWidth: 1, borderColor: t.colors.border, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.sm },
  tagOn: { backgroundColor: t.colors.primary, borderColor: t.colors.text },
  tagText: { ...type.caption, color: t.colors.text },
}));

const useStyles = makeStyles((t) => ({
  page: { flex: 1, backgroundColor: t.colors.surface },
  bar: { height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: t.space[5] },
  scroll: { paddingHorizontal: t.space[5], paddingBottom: 120, maxWidth: 760, width: '100%', alignSelf: 'center', gap: t.space[4] },
  kicker: { ...t.type.eyebrow, color: t.colors['accent-text'], marginBottom: t.space[2] },
  title: { ...t.type.display, color: t.colors.text },
  dek: { ...t.type.callout, color: t.colors['text-muted'], marginTop: t.space[2] },
  rule: { height: StyleSheet.hairlineWidth, backgroundColor: t.colors.border },
  ruleHeavy: { height: 1, backgroundColor: t.colors.border },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: t.space[3] },
  section: { ...t.type.eyebrow, color: t.colors['text-subtle'] },
  sectionAction: { ...t.type.subhead, color: t.colors['accent-text'] },
  paperRow: { flexDirection: 'row', gap: t.space[3], paddingVertical: t.space[4], borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.colors.border },
  paperTitle: { ...t.type.headline, color: t.colors.text },
  paperBy: { ...t.type.footnote, color: t.colors['text-muted'], marginTop: t.space[1] },
  paperAbs: { ...t.type.footnote, color: t.colors['text-muted'], marginTop: t.space[2] },
  paperMeta: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], marginTop: t.space[2] },
  metaText: { ...t.type.caption, color: t.colors['text-subtle'] },
  oa: { flexDirection: 'row', alignItems: 'center', gap: t.space[1] },
  oaText: { ...t.type.caption, color: t.colors['accent-text'] },
}));
