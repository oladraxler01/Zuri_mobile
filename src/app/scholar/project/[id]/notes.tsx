import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { WithProject } from '@/components/research/parts';
import { useResearch } from '@/context/research-context';
import { BottomSheet, Text, TextField } from '@/theme';

export default function ProjectNotesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const research = useResearch();
  /** 'new', a note's id, or nothing open. */
  const [editing, setEditing] = useState<string | null>(null);
  const [text, setText] = useState('');
  const close = () => setEditing(null);
  const open = (which: string, words = '') => {
    setText(words);
    setEditing(which);
  };
  return (
    <WithProject id={id}>
      {(project) => (
        <>
          <Layer leave="back" leaveTo={`/scholar/project/${id}`} title="My notes" actions={[{ icon: 'add', label: 'Add a note', onPress: () => open('new') }]}>
            {!project.notes.length && <Text color="text-muted">Ideas and questions of your own go here.</Text>}
            <Rows>
              {project.notes.map((n) => (
                <Row key={n.id} icon="document-text-outline" title={n.text} onPress={() => open(n.id, n.text)} />
              ))}
            </Rows>
          </Layer>
          <BottomSheet
            visible={!!editing}
            onDismiss={close}
            title={editing === 'new' ? 'New note' : 'Your note'}
            primary={{
              label: 'Save',
              disabled: !text.trim(),
              onPress: () => {
                research.saveNote(id, { id: editing === 'new' ? undefined : editing!, text: text.trim() });
                close();
              },
            }}
          >
            <TextField label="Note" value={text} onChangeText={setText} multiline />
            {editing !== 'new' && (
              <TextLink
                tone="danger"
                label="Delete it"
                onPress={() => {
                  research.removeNote(id, editing!);
                  close();
                }}
              />
            )}
          </BottomSheet>
        </>
      )}
    </WithProject>
  );
}
