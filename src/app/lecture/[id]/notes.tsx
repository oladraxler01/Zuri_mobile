import React, { useState } from 'react';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { lectureRef } from '@/components/lecture/lecture-card';
import { withLecture } from '@/components/lecture/use-lecture';
import { NoteLayer } from '@/components/study/note-layer';
import { Text } from '@/theme';

/** Notes as a list of headings; each one opens by itself. */
export default withLecture(function LectureNotesScreen({ lecture }) {
  const { notes } = lecture.analysis;
  const [open, setOpen] = useState<number | null>(null);

  if (open !== null && notes[open]) {
    const next = notes[open + 1];
    return (
      <NoteLayer
        key={open}
        note={notes[open]}
        refId={lectureRef(lecture)}
        onLeave={() => setOpen(null)}
        next={next ? { label: `Next: ${next.heading}`, onPress: () => setOpen(open + 1) } : undefined}
      />
    );
  }
  return (
    <Layer leave="back" leaveTo={`/lecture/${lecture.id}`} label={lecture.courseCode} title="Notes">
      {notes.length ? (
        <Rows>
          {notes.map((n, i) => (
            <Row key={`${i}-${n.heading}`} icon="book-outline" title={n.heading} onPress={() => setOpen(i)} />
          ))}
        </Rows>
      ) : (
        <Text color="text-muted">There are no notes for this one yet.</Text>
      )}
      {notes.length > 1 && <TextLink label="Read from the start" onPress={() => setOpen(0)} />}
    </Layer>
  );
});
