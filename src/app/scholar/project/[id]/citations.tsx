import React, { useState } from 'react';
import { Share } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Layer } from '@/components/layers';
import { WithProject } from '@/components/research/parts';
import { PickSheet } from '@/components/ui/pick-sheet';
import { useResearch } from '@/context/research-context';
import { Button, Text } from '@/theme';
import type { CitationStyle } from '@/types/research';
import { formatCitation, STYLE_LABEL } from '@/utils/research';

const STYLES = (Object.keys(STYLE_LABEL) as CitationStyle[]).map((key) => ({ key, label: STYLE_LABEL[key] }));

/** Every paper, ready to paste into an assignment. */
export default function CitationsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const research = useResearch();
  const [choosing, setChoosing] = useState(false);
  return (
    <WithProject id={id} needsPapers={1}>
      {(project, papers) => {
        const style = project.citationStyle;
        const list = [...papers].sort((a, b) => (a.authors[0] ?? a.title).localeCompare(b.authors[0] ?? b.title)).map((p) => ({ id: p.id, text: formatCitation(p, style) }));
        return (
          <>
            <Layer
              leave="back"
              leaveTo={`/scholar/project/${id}`}
              label={STYLE_LABEL[style]}
              title="Citations"
              actions={[{ icon: 'options-outline', label: 'Citation style', onPress: () => setChoosing(true) }]}
              footer={<Button label="Share them all" onPress={() => Share.share({ message: list.map((c) => c.text).join(style === 'bibtex' ? '\n\n' : '\n') }).catch(() => {})} block />}
            >
              {list.map((c) => (
                <Text key={c.id} selectable>
                  {c.text}
                </Text>
              ))}
              <Text variant="footnote" color="text-muted">
                Check names and capitals against your course’s guide before you submit.
              </Text>
            </Layer>
            <PickSheet visible={choosing} title="Citation style" options={STYLES} value={style} onPick={(citationStyle) => research.updateProject(id, { citationStyle })} onDismiss={() => setChoosing(false)} />
          </>
        );
      }}
    </WithProject>
  );
}
