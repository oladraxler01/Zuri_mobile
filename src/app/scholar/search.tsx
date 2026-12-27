import React, { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, Rows, TextLink } from '@/components/layers';
import { PaperRow } from '@/components/research/parts';
import { Choices } from '@/components/ui/choices';
import { SwitchRow } from '@/components/ui/switch-row';
import { useResearch } from '@/context/research-context';
import { searchPapers, type PaperSort } from '@/services/scholar-api';
import { BottomSheet, Button, Text, TextField } from '@/theme';
import type { Paper } from '@/types/research';

interface Filter {
  sort: PaperSort;
  since: number | null;
  freeOnly: boolean;
}
const SORTS: { key: PaperSort; label: string }[] = [
  { key: 'relevance', label: 'Most relevant' },
  { key: 'cited', label: 'Most cited' },
  { key: 'newest', label: 'Newest' },
];
const SINCE = [
  { key: null, label: 'Any time' },
  { key: 2015, label: '2015' },
  { key: 2020, label: '2020' },
];

/** Search papers (OpenAlex). ?projectId= puts results straight into a project. */
export default function SearchPapersScreen() {
  const params = useLocalSearchParams<{ q?: string; projectId?: string }>();
  const research = useResearch();
  const project = research.projects.find((p) => p.id === params.projectId);
  const [query, setQuery] = useState(params.q ?? '');
  const [filter, setFilter] = useState<Filter>({ sort: 'relevance', since: null, freeOnly: false });
  const [draft, setDraft] = useState<Filter | null>(null);
  const [found, setFound] = useState<{ papers: Paper[]; total: number; page: number } | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'failed'>(params.q ? 'loading' : 'idle');

  const run = async (page = 1, f = filter) => {
    const q = query.trim();
    if (!q) return;
    setState('loading');
    try {
      const r = await searchPapers(q, { sort: f.sort, fromYear: f.since ?? undefined, openAccessOnly: f.freeOnly, page });
      setFound((was) => ({ papers: page === 1 ? r.papers : [...(was?.papers ?? []), ...r.papers], total: r.total, page }));
      setState('idle');
    } catch {
      setState('failed');
    }
  };
  useEffect(() => {
    // Results are only set after the answer arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (params.q) run();
    // Only for the words this screen was opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const papers = found?.papers ?? [];
  return (
    <>
      <Layer
        leave="back"
        leaveTo="/research"
        label={project ? `For “${project.title}”` : undefined}
        headerActions={found ? [{ icon: 'options-outline', label: 'Filter', onPress: () => setDraft(filter), dot: filter.sort !== 'relevance' || filter.since !== null || filter.freeOnly }] : undefined}
        footer={state === 'failed' ? <Button label="Try again" onPress={() => run()} block /> : undefined}
      >
        <TextField label="Search papers" value={query} onChangeText={setQuery} onSubmitEditing={() => run()} returnKeyType="search" autoFocus={!params.q} placeholder="A topic, a title or an author" />
        {state === 'failed' && <Text>Search didn’t work. Check your connection.</Text>}
        {state !== 'failed' && (
          <Rows>
            {papers.map((p) => {
              const inside = !!project?.sourceIds.includes(p.id);
              return (
                <PaperRow
                  key={p.id}
                  paper={p}
                  projectId={project?.id}
                  trailing={
                    project && (
                      <Button
                        size="sm"
                        variant={inside ? 'text' : 'tonal'}
                        label={inside ? 'Added' : 'Add'}
                        accessibilityLabel={`${inside ? 'Remove' : 'Add'} ${p.title}`}
                        onPress={() => (inside ? research.removeSource(project.id, p.id) : research.addSource(project.id, p))}
                      />
                    )
                  }
                />
              );
            })}
          </Rows>
        )}
        {state === 'loading' && <Text color="text-muted">Searching…</Text>}
        {state === 'idle' && found && !papers.length && <Text color="text-muted">No papers found. Try fewer or broader words.</Text>}
        {state === 'idle' && found && papers.length > 0 && papers.length < found.total && <TextLink label="Show more" onPress={() => run(found.page + 1)} />}
        <Text variant="caption" color="text-muted">
          Papers come from OpenAlex, an open catalogue. Only your search words are sent.
        </Text>
      </Layer>
      <BottomSheet
        visible={!!draft}
        onDismiss={() => setDraft(null)}
        title="Filter papers"
        primary={{
          label: 'Show papers',
          onPress: () => {
            setFilter(draft!);
            run(1, draft!);
            setDraft(null);
          },
        }}
      >
        {draft && (
          <>
            <Choices label="Show" options={SORTS} value={draft.sort} onChange={(sort) => setDraft({ ...draft, sort })} />
            <Choices label="Since" options={SINCE.map((s) => ({ key: s.key === null ? null : String(s.key), label: s.label }))} value={draft.since === null ? null : String(draft.since)} onChange={(y) => setDraft({ ...draft, since: y === null ? null : Number(y) })} />
            <SwitchRow title="Free to read only" value={draft.freeOnly} onChange={(freeOnly) => setDraft({ ...draft, freeOnly })} />
          </>
        )}
      </BottomSheet>
    </>
  );
}
