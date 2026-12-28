import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, Row, Rows, TextLink, type IconName } from '@/components/layers';
import { openPaper, WithProject } from '@/components/research/parts';
import { Choices } from '@/components/ui/choices';
import { useResearch } from '@/context/research-context';
import { BottomSheet, Text } from '@/theme';
import type { EvidenceStance } from '@/types/research';
import { deriveThemes, inText } from '@/utils/research';

const STANCE: Record<EvidenceStance, { icon: IconName; label: string }> = {
  supports: { icon: 'checkmark-circle-outline', label: 'Supports your question' },
  contradicts: { icon: 'close-circle-outline', label: 'Goes against it' },
  background: { icon: 'information-circle-outline', label: 'Background' },
};
const NO_THEME = '';

/** Quotes saved from papers, and what each one does for the question. */
export default function EvidenceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const research = useResearch();
  const [openId, setOpenId] = useState<string | null>(null);
  const close = () => setOpenId(null);
  return (
    <WithProject id={id} needsPapers={1}>
      {(project, papers) => {
        const open = project.evidence.find((e) => e.id === openId);
        const paper = papers.find((p) => p.id === open?.paperId);
        const themes = deriveThemes(papers, project.themes).slice(0, 6);
        return (
          <>
            <Layer leave="back" leaveTo={`/scholar/project/${id}`} title="Evidence">
              {!project.evidence.length && <Text color="text-muted">Open a paper, then Main findings. Tap a sentence to save it here.</Text>}
              <Rows>
                {project.evidence.map((e) => (
                  <Row key={e.id} icon={STANCE[e.stance].icon} title={`“${e.quote}”`} hint={STANCE[e.stance].label} onPress={() => setOpenId(e.id)} />
                ))}
              </Rows>
            </Layer>
            <BottomSheet
              visible={!!open}
              onDismiss={close}
              title={open ? STANCE[open.stance].label : ''}
              primary={{
                label: 'Open the paper',
                onPress: () => {
                  close();
                  if (open) openPaper(open.paperId, id);
                },
              }}
            >
              {open && (
                <>
                  <Text>“{open.quote}”</Text>
                  {paper && <Text color="text-muted">{`${inText(paper)} ${paper.title}`}</Text>}
                  {themes.length > 0 && (
                    <Choices
                      label="Theme"
                      options={[{ key: NO_THEME, label: 'None' }, ...themes.map((t) => ({ key: t.name, label: t.name }))]}
                      value={open.theme ?? NO_THEME}
                      onChange={(t) => research.updateEvidence(id, open.id, { theme: t || undefined })}
                    />
                  )}
                  <TextLink
                    tone="danger"
                    label="Remove this quote"
                    onPress={() => {
                      close();
                      research.removeEvidence(id, open.id);
                    }}
                  />
                </>
              )}
            </BottomSheet>
          </>
        );
      }}
    </WithProject>
  );
}
