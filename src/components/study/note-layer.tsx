import React from 'react';
import { BackHandler } from 'react-native';
import { Layer, TextLink } from '@/components/layers';
import { ReportAnswer } from '@/components/report-answer';
import { Text } from '@/theme';
import type { NoteSection } from '@/types/lecture';

/** One section of notes, with room to read it. */
export function NoteLayer({ note, refId, onLeave, next }: { note: NoteSection; refId?: string; onLeave: () => void; next?: { label: string; onPress: () => void } }) {
  // The phone's own back button closes the note, not the whole list.
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onLeave();
      return true;
    });
    return () => sub.remove();
  }, [onLeave]);

  return (
    <Layer leave="back" onLeave={onLeave} label="Notes" title={note.heading} footer={next ? <TextLink center {...next} /> : null}>
      {note.points.map((point, i) => (
        <Text key={i}>{point}</Text>
      ))}
      <ReportAnswer text={[note.heading, ...note.points].join('\n')} surface="notes" refId={refId} />
    </Layer>
  );
}
