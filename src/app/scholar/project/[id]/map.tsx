import React, { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { openPaper, WithProject } from '@/components/research/parts';
import { useResearch } from '@/context/research-context';
import { BottomSheet, Text, TextField } from '@/theme';
import { deriveThemes } from '@/utils/research';

/** What the papers have in common, theme by theme. */
export default function ThemesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const research = useResearch();
  const [sheet, setSheet] = useSheet<'add' | 'theme'>();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState('');
  const close = () => setSheet(null);
  return (
    <WithProject id={id} needsPapers={2}>
      {(project, papers) => {
        const themes = deriveThemes(papers, project.themes);
        const theme = themes.find((t) => t.name === picked);
        return (
          <>
            <Layer
              leave="back"
              leaveTo={`/scholar/project/${id}`}
              title="Themes"
              actions={[
                {
                  icon: 'add',
                  label: 'Add a theme',
                  onPress: () => {
                    setName('');
                    setSheet('add');
                  },
                },
              ]}
            >
              {!themes.length && <Text color="text-muted">These papers don’t share a topic yet.</Text>}
              <Rows>
                {themes.map((t) => (
                  <Row
                    key={t.name}
                    icon="albums-outline"
                    title={t.name}
                    hint={`${t.paperIds.length} ${t.paperIds.length === 1 ? 'paper' : 'papers'}`}
                    onPress={() => {
                      setPicked(t.name);
                      setSheet('theme');
                    }}
                  />
                ))}
              </Rows>
            </Layer>
            <BottomSheet
              visible={sheet === 'add'}
              onDismiss={close}
              title="Add a theme"
              primary={{
                label: 'Add',
                disabled: !name.trim(),
                onPress: () => {
                  research.updateProject(id, { themes: [...new Set([...project.themes, name.trim()])] });
                  close();
                },
              }}
            >
              <TextField label="Theme" value={name} onChangeText={setName} />
            </BottomSheet>
            <BottomSheet visible={sheet === 'theme'} onDismiss={close} title={picked}>
              <Rows>
                {papers
                  .filter((p) => theme?.paperIds.includes(p.id))
                  .map((p) => (
                    <Row
                      key={p.id}
                      icon="document-text-outline"
                      title={p.title}
                      onPress={() => {
                        close();
                        openPaper(p.id, id);
                      }}
                    />
                  ))}
              </Rows>
              {theme && !theme.paperIds.length && <Text color="text-muted">No papers here yet.</Text>}
              {theme?.custom && (
                <TextLink
                  tone="danger"
                  label="Remove this theme"
                  onPress={() => {
                    research.updateProject(id, { themes: project.themes.filter((x) => x !== picked) });
                    close();
                  }}
                />
              )}
            </BottomSheet>
          </>
        );
      }}
    </WithProject>
  );
}
