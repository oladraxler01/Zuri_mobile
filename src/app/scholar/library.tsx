import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows, TextTabs } from '@/components/layers';
import { PaperRow } from '@/components/research/parts';
import { useResearch } from '@/context/research-context';
import { Text, TextField } from '@/theme';

type View = 'papers' | 'projects' | 'archived';

/** Every paper saved or used, and every project. All of it opens offline. */
export default function ResearchLibraryScreen() {
  const research = useResearch();
  const [view, setView] = useState<View>('papers');
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const papers = Object.values(research.papers)
    .filter((p) => !q || `${p.title} ${p.authors.join(' ')}`.toLowerCase().includes(q))
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
  const archived = research.projects.filter((p) => p.archived);
  const projects = (view === 'archived' ? archived : research.projects.filter((p) => !p.archived)).filter((p) => !q || p.title.toLowerCase().includes(q));
  const tabs: { key: View; label: string }[] = [
    { key: 'papers', label: 'Papers' },
    { key: 'projects', label: 'Projects' },
  ];
  if (archived.length) tabs.push({ key: 'archived', label: 'Archived' });

  return (
    <Layer
      leave="back"
      leaveTo="/research"
      title="Saved"
      actions={[
        {
          icon: searching ? 'close' : 'search',
          label: searching ? 'Stop searching' : 'Search what you saved',
          onPress: () => {
            setSearching(!searching);
            setQuery('');
          },
        },
      ]}
    >
      <TextTabs options={tabs} value={view} onChange={setView} />
      {searching && <TextField label="Search what you saved" value={query} onChangeText={setQuery} autoFocus />}
      {view === 'papers' ? (
        papers.length ? (
          <Rows>
            {papers.map((p) => (
              <PaperRow key={p.id} paper={p} />
            ))}
          </Rows>
        ) : (
          <Text color="text-muted">{q ? 'Nothing matches that.' : 'Papers you save show here.'}</Text>
        )
      ) : projects.length ? (
        <Rows>
          {projects.map((p) => (
            <Row key={p.id} icon="book-outline" title={p.title} hint={`${p.sourceIds.length} ${p.sourceIds.length === 1 ? 'paper' : 'papers'}`} onPress={() => router.push(`/scholar/project/${p.id}` as Href)} />
          ))}
        </Rows>
      ) : (
        <Text color="text-muted">{q ? 'Nothing matches that.' : 'No projects yet.'}</Text>
      )}
    </Layer>
  );
}
