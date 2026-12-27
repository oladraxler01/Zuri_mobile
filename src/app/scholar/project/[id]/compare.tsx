import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, Row, Rows, TextLink, TextTabs } from '@/components/layers';
import { openPaper, WithProject } from '@/components/research/parts';
import { BottomSheet, Text } from '@/theme';
import { inText, keyFindings } from '@/utils/research';

/** Two papers, one at a time: the same questions asked of each. */
export default function CompareScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [pair, setPair] = useState<[string, string] | null>(null);
  const [side, setSide] = useState<'0' | '1'>('0');
  const [choosing, setChoosing] = useState(false);
  return (
    <WithProject id={id} needsPapers={2}>
      {(project, papers) => {
        const ids = pair ?? [papers[0].id, papers[1].id];
        const at = side === '0' ? 0 : 1;
        const paper = papers.find((p) => p.id === ids[at]) ?? papers[at];
        const other = papers.find((p) => p.id === ids[1 - at]);
        const shared = other ? paper.topics.filter((t) => other.topics.includes(t)).slice(0, 3) : [];
        const quotes = project.evidence.filter((e) => e.paperId === paper.id).length;
        const facts = [
          { q: 'Main finding', a: keyFindings(paper)[0] ?? 'No summary is available. Open the paper to read it.' },
          { q: 'Published', a: [paper.year, paper.venue].filter(Boolean).join(', ') || 'Not listed' },
          { q: 'Cited by', a: `${paper.citedBy.toLocaleString()} papers` },
          { q: 'In your evidence', a: `${quotes} ${quotes === 1 ? 'quote' : 'quotes'}` },
          { q: 'Both are about', a: shared.join(', ') || 'No topic in common' },
        ];
        return (
          <>
            <Layer leave="back" leaveTo={`/scholar/project/${id}`} title="Compare">
              <TextTabs options={ids.map((pid, i) => ({ key: String(i) as '0' | '1', label: papers.find((p) => p.id === pid) ? inText(papers.find((p) => p.id === pid)!).replace(/[()]/g, '') : `Paper ${i + 1}` }))} value={side} onChange={setSide} />
              <Text variant="headline">{paper.title}</Text>
              <Rows>
                {facts.map((f) => (
                  <Row key={f.q} title={f.a} hint={f.q} />
                ))}
              </Rows>
              <TextLink label="Open this paper" onPress={() => openPaper(paper.id, id)} />
              {papers.length > 2 && <TextLink label="Compare a different paper" onPress={() => setChoosing(true)} />}
            </Layer>
            <BottomSheet visible={choosing} onDismiss={() => setChoosing(false)} title={`Instead of ${inText(paper)}`}>
              <Rows>
                {papers
                  .filter((p) => !ids.includes(p.id))
                  .map((p) => (
                    <Row
                      key={p.id}
                      icon="document-text-outline"
                      title={p.title}
                      onPress={() => {
                        setPair(at === 0 ? [p.id, ids[1]] : [ids[0], p.id]);
                        setChoosing(false);
                      }}
                    />
                  ))}
              </Rows>
            </BottomSheet>
          </>
        );
      }}
    </WithProject>
  );
}
