import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, Row, Rows } from '@/components/layers';
import { Choices } from '@/components/ui/choices';
import { useResearch } from '@/context/research-context';
import { usePaper } from '@/hooks/use-paper';
import { BottomSheet, Text } from '@/theme';
import type { EvidenceStance } from '@/types/research';
import { sentences } from '@/utils/research';

const STANCES: { key: EvidenceStance; label: string }[] = [
  { key: 'supports', label: 'Supports it' },
  { key: 'contradicts', label: 'Goes against it' },
  { key: 'background', label: 'Background' },
];

/** The paper's own summary, a sentence at a time. Tapping one saves it as evidence. */
export default function FindingsScreen() {
  const { id, projectId } = useLocalSearchParams<{ id: string; projectId?: string }>();
  const research = useResearch();
  const { paper, failed } = usePaper(id);
  const projects = research.projects.filter((p) => !p.archived);
  const [quote, setQuote] = useState<string | null>(null);
  const [stance, setStance] = useState<EvidenceStance>('supports');
  const [target, setTarget] = useState(projectId ?? '');
  const into = projects.find((p) => p.id === target) ?? projects[0];
  const savedIn = (s: string) => projects.some((p) => p.evidence.some((e) => e.paperId === id && e.quote === s));

  const save = () => {
    const words = quote!;
    setQuote(null);
    if (!into) return router.push('/scholar/project/new' as Href);
    research.addSource(into.id, paper!);
    research.addEvidence(into.id, { paperId: id, quote: words, stance });
  };

  return (
    <>
      <Layer leave="back" leaveTo={`/scholar/paper/${id}`} title="Main findings">
        {!paper && <Text color="text-muted">{failed ? 'That didn’t load.' : 'Loading…'}</Text>}
        {paper && <Text color="text-muted">Tap a sentence to save it as evidence.</Text>}
        <Rows>
          {sentences(paper?.abstract).map((s, i) => (
            <Row key={i} icon={savedIn(s) ? 'checkmark-circle' : undefined} title={s} hint={savedIn(s) ? 'Saved' : undefined} trailing={<></>} onPress={() => setQuote(s)} />
          ))}
        </Rows>
      </Layer>
      <BottomSheet visible={!!quote} onDismiss={() => setQuote(null)} title={into ? 'Save as evidence' : 'Start a project first'} primary={{ label: into ? 'Save' : 'New project', onPress: save }}>
        <Text>“{quote}”</Text>
        {into && <Choices label="For your question, this" options={STANCES} value={stance} onChange={setStance} />}
        {projects.length > 1 && <Choices label="Project" options={projects.map((p) => ({ key: p.id, label: p.title }))} value={into.id} onChange={setTarget} />}
      </BottomSheet>
    </>
  );
}
