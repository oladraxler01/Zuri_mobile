import React, { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useInstitution } from '@/context/institution-context';
import { EdPage, Masthead, Rule, PaperRow, useEdStyles } from '@/components/research/editorial';
import { ErrorState } from '@/components/states/state-view';
import { findInstitution, institutionWorks, type InstitutionInfo, type PaperSort } from '@/services/scholar-api';
import type { Paper } from '@/types/research';
import { useSchoolWords } from '@/context/school-words-context';
import { makeStyles, useTheme } from '@/theme';

/** Institutional research search: papers by the university's own authors (OpenAlex). */
export default function InstitutionResearchScreen() {
  const words = useSchoolWords();
  const { colors } = useTheme();
  const edStyles = useEdStyles();
  const styles = useStyles();
  const { hierarchy, status } = useInstitution();
  const schoolName = hierarchy?.name ?? '';
  const [inst, setInst] = useState<InstitutionInfo | null | undefined>(undefined);
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<PaperSort>('cited');
  const [papers, setPapers] = useState<Paper[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (status === 'loading') return;
    if (!schoolName) {
      setInst(null);
      return;
    }
    setInst(undefined);
    findInstitution(schoolName)
      .then((i) => setInst(i ?? null))
      .catch((e) => {
        setInst(null);
        setError(e.message);
      });
  }, [schoolName, status]);

  const run = async (q = query) => {
    if (!inst) return;
    setLoading(true);
    setError('');
    try {
      const r = await institutionWorks(inst.id, q, sort);
      setPapers(r.papers);
      setTotal(r.total);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (inst) run();
  }, [inst, sort]);

  return (
    <EdPage edges={['top', 'bottom']}>
      <Masthead
        kicker="INSTITUTIONAL RESEARCH"
        title={inst?.name ?? (schoolName || `Your ${words.school}`)}
        dek={inst ? `${inst.worksCount.toLocaleString()} publications by authors at this ${words.institution}, from OpenAlex.` : `Research published by your ${words.school}’s staff and students.`}
      />
      <Rule heavy />
      {inst === undefined ? (
        <ActivityIndicator color={colors['accent-text']} style={{ marginTop: 30 }} />
      ) : inst === null ? (
        error ? (
          <ErrorState kind="network" message={error} compact />
        ) : (
          <Text style={edStyles.body}>
            {schoolName ? `“${schoolName}” wasn’t found in the OpenAlex catalogue.` : 'No school is linked to this account yet.'}
          </Text>
        )
      ) : (
        <>
          <View style={styles.row}>
            <TextInput
              style={[edStyles.input, { flex: 1 }]}
              value={query}
              onChangeText={setQuery}
              onSubmitEditing={() => run()}
              placeholder={`Search ${inst.name} research`}
              placeholderTextColor={colors['text-subtle']}
              returnKeyType="search"
            />
            <Pressable style={styles.go} onPress={() => run()} accessibilityLabel="Search">
              <Ionicons name="search" size={18} color={colors.surface} />
            </Pressable>
          </View>
          <View style={styles.tags}>
            {(['cited', 'newest', 'relevance'] as PaperSort[]).map((s) => (
              <Pressable key={s} style={[edStyles.tag, sort === s && edStyles.tagOn]} onPress={() => setSort(s)}>
                <Text style={[edStyles.tagText, sort === s && { color: colors.surface }]}>{s === 'cited' ? 'Most cited' : s === 'newest' ? 'Newest' : 'Most relevant'}</Text>
              </Pressable>
            ))}
          </View>
          {!!error && <ErrorState kind="network" message={error} onRetry={() => run()} compact />}
          {loading ? (
            <ActivityIndicator color={colors['accent-text']} style={{ marginTop: 20 }} />
          ) : (
            <>
              <Text style={edStyles.muted}>{total.toLocaleString()} papers</Text>
              {papers.map((p) => (
                <PaperRow key={p.id} paper={p} />
              ))}
            </>
          )}
        </>
      )}
      <Text style={styles.credit}>Data from OpenAlex. Only the {words.institution} name and your search words are sent.</Text>
    </EdPage>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: t.space[3] },
  go: { width: 46, height: 46, backgroundColor: t.colors.text, alignItems: 'center', justifyContent: 'center', borderRadius: 2 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  credit: { ...t.type.caption, color: t.colors['text-subtle'], textAlign: 'center', marginTop: t.space[3] },
}));
