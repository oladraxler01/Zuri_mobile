import React, { useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useResearch } from '@/context/research-context';
import { useAcademic } from '@/context/academic-context';
import { useNetwork } from '@/context/network-context';
import { PreviewBanner } from '@/components/preview-banner';
import { EdPage, Masthead, SectionHead, PaperRow, useEdStyles } from '@/components/research/editorial';
import { makeStyles, useTheme } from '@/theme';

/** Research home: search the literature, your projects, saved papers. */
export default function ResearchHomeScreen() {
  const { colors } = useTheme();
  const edStyles = useEdStyles();
  const styles = useStyles();
  const { projects, saved, papers } = useResearch();
  const { state } = useAcademic();
  const { isOnline } = useNetwork();
  const [query, setQuery] = useState('');

  const active = projects.filter((p) => !p.archived);
  const recentSaved = saved.slice(0, 4).map((id) => papers[id]).filter(Boolean);
  const suggestions = state.courses.slice(0, 4).map((c) => c.title);
  const search = (q: string) => q.trim() && router.push({ pathname: '/scholar/search', params: { q: q.trim() } } as any);

  return (
    <EdPage back={false} right={<Pressable onPress={() => router.push('/scholar/library' as Href)} hitSlop={10} accessibilityLabel="Library"><Ionicons name="library-outline" size={22} color={colors.text} /></Pressable>}>
      <Masthead kicker="ZURI RESEARCH" title="Research" dek="Search millions of scholarly papers, collect evidence into projects, and draft a synthesis with every source cited." />
      <PreviewBanner message="Search is live. Projects stay on this phone, and syntheses quote your sources rather than writing new text." style={{ marginBottom: 12 }} />

      <View style={styles.searchRow}>
        <TextInput
          style={[edStyles.input, { flex: 1 }]}
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => search(query)}
          placeholder="Search papers, authors, topics"
          placeholderTextColor={colors['text-subtle']}
          returnKeyType="search"
        />
        <Pressable onPress={() => search(query)} style={styles.go} accessibilityLabel="Search">
          <Ionicons name="arrow-forward" size={20} color={colors.surface} />
        </Pressable>
      </View>
      {!isOnline && <Text style={edStyles.muted}>You’re offline. Saved papers and projects still open; searching needs a connection.</Text>}
      <View style={styles.suggest}>
        {suggestions.map((s) => (
          <Pressable key={s} style={edStyles.tag} onPress={() => search(s)}>
            <Text style={edStyles.tagText}>{s}</Text>
          </Pressable>
        ))}
      </View>

      <SectionHead title={`Projects · ${active.length}`} action={{ label: 'New project', onPress: () => router.push('/scholar/project/new' as Href) }} />
      {active.length === 0 ? (
        <Pressable style={styles.empty} onPress={() => router.push('/scholar/project/new' as Href)}>
          <Text style={styles.emptyTitle}>Start your first research project</Text>
          <Text style={edStyles.muted}>Give it a question, add sources from search, extract evidence, and Zuri drafts the synthesis and citations.</Text>
        </Pressable>
      ) : (
        active.map((p) => (
          <Pressable key={p.id} style={({ pressed }) => [styles.project, pressed && { opacity: 0.75 }]} onPress={() => router.push(`/scholar/project/${p.id}` as Href)}>
            <Text style={styles.projectTitle}>{p.title}</Text>
            {!!p.question && <Text style={styles.projectQ} numberOfLines={2}>{p.question}</Text>}
            <Text style={styles.projectMeta}>
              {p.sourceIds.length} sources · {p.evidence.length} evidence · {p.notes.length} notes
            </Text>
          </Pressable>
        ))
      )}

      {recentSaved.length > 0 && (
        <>
          <SectionHead title="Recently saved" action={{ label: 'Library', onPress: () => router.push('/scholar/library' as Href) }} />
          {recentSaved.map((p) => (
            <PaperRow key={p.id} paper={p} />
          ))}
        </>
      )}

      <Text style={styles.credit}>Paper data from OpenAlex, an open catalogue of scholarly works. Only your search words are sent.</Text>
    </EdPage>
  );
}

const useStyles = makeStyles((t) => ({
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], marginTop: t.space[2] },
  go: { width: 52, height: 52, backgroundColor: t.colors.primary, alignItems: 'center', justifyContent: 'center', borderRadius: t.radius.md },
  suggest: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  empty: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, boxShadow: t.shadows.card, padding: t.space[4], gap: t.space[2] },
  emptyTitle: { ...t.type['title-2'], color: t.colors.text },
  project: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, boxShadow: t.shadows.card, padding: t.space[4], gap: t.space[1] },
  projectTitle: { ...t.type['title-2'], color: t.colors.text },
  projectQ: { ...t.type.callout, color: t.colors['text-muted'] },
  projectMeta: { ...t.type.caption, color: t.colors['text-subtle'] },
  credit: { ...t.type.caption, color: t.colors['text-subtle'], textAlign: 'center', marginTop: t.space[4] },
}));
