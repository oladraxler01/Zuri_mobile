import React, { useState } from 'react';
import { Share } from 'react-native';
import { Choices } from '@/components/ui/choices';
import { BottomSheet, Text } from '@/theme';
import type { CitationStyle, Paper } from '@/types/research';
import { formatCitation, STYLE_LABEL } from '@/utils/research';

const STYLES = (Object.keys(STYLE_LABEL) as CitationStyle[]).map((key) => ({ key, label: STYLE_LABEL[key] }));

export function CiteSheet({ paper, visible, onDismiss }: { paper: Paper; visible: boolean; onDismiss: () => void }) {
  const [style, setStyle] = useState<CitationStyle>('apa');
  const text = formatCitation(paper, style);
  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title="Cite it" primary={{ label: 'Share it', onPress: () => Share.share({ message: text }).catch(() => {}) }}>
      <Text selectable>{text}</Text>
      <Choices options={STYLES} value={style} onChange={setStyle} />
    </BottomSheet>
  );
}
