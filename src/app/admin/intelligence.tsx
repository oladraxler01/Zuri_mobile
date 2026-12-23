import React, { useMemo, useState } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ZuriFonts } from '@/constants/zuri-theme';
import { UI } from '@/constants/zuri-ui';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { ScreenShell, Panel, InfoNote } from '@/components/dashboard';
import { SourceCard } from '@/components/source-card';
import { AICostsPanel } from '@/components/admin/ai-costs-panel';
import { searchSources } from '@/utils/source-search';
import { useSchoolWords } from '@/context/school-words-context';
import { capital } from '@/utils/school-words';

/** University-wide intelligence: AI cost, research output, knowledge search. Real data only. */
export default function UniversityIntelligenceScreen() {
  const words = useSchoolWords();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const [query, setQuery] = useState('');
  const hits = useMemo(() => (query.trim() ? searchSources(query, { lectures, materials }, {}, 6) : []), [query, lectures, materials]);

  return (
    <ScreenShell back eyebrow={`${words.school.toUpperCase()}-WIDE`} title="Academic intelligence" edges={['top', 'bottom']}>
      <AICostsPanel />
      <Panel title="Institutional research" subtitle={`Papers published by your ${words.school}, from OpenAlex`} action={{ label: 'Open', onPress: () => router.push('/admin/research' as Href) }}>
        <Text style={styles.muted}>Search and browse the research output of your staff and students, most cited first.</Text>
      </Panel>

      <Panel title="Knowledge search" subtitle={`Search the ${words.lectures} and materials on this device`}>
        <View style={styles.search}>
          <Ionicons name="search" size={16} color={UI.muted} />
          <TextInput style={styles.searchInput} value={query} onChangeText={setQuery} placeholder="Search a concept, method or topic" placeholderTextColor={UI.muted} />
        </View>
        {!!query.trim() && (
          <View style={{ gap: 8, marginTop: 12 }}>
            {hits.length ? hits.map((h, i) => <SourceCard key={`${h.id}-${h.location}`} hit={h} index={i} />) : <Text style={styles.muted}>No matches in content on this device.</Text>}
          </View>
        )}
      </Panel>

      <InfoNote text={`School-wide mastery, shared difficulties and ${words.course} comparisons aren't available yet. ${capital(words.course)} enrolment is under Analytics.`} />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: UI.border,
    backgroundColor: UI.bg,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, fontFamily: ZuriFonts.bodyRegular, fontSize: 14, color: UI.ink },
  muted: { fontFamily: ZuriFonts.bodyRegular, fontSize: 13, color: UI.muted },
});
