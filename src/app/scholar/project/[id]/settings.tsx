import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, Row, Rows } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { WithProject } from '@/components/research/parts';
import { PickSheet } from '@/components/ui/pick-sheet';
import { useAcademic } from '@/context/academic-context';
import { useResearch } from '@/context/research-context';
import { askFirst } from '@/services/ask-first';
import { BottomSheet, TextField } from '@/theme';
import type { ResearchProject } from '@/types/research';

const NONE = '';

export default function ProjectSettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const research = useResearch();
  const { state } = useAcademic();
  const [sheet, setSheet] = useSheet<'words' | 'course'>();
  const [title, setTitle] = useState('');
  const [question, setQuestion] = useState('');
  const close = () => setSheet(null);

  const edit = (p: ResearchProject) => {
    setTitle(p.title);
    setQuestion(p.question);
    setSheet('words');
  };
  const remove = () =>
    askFirst('Delete this project?', 'Its quotes and notes go too. Your saved papers stay.', [
      { text: 'Keep it', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          router.dismissTo('/research' as Href);
          research.deleteProject(id);
        },
      },
    ]);

  return (
    <WithProject id={id}>
      {(project) => (
        <>
          <Layer leave="back" leaveTo={`/scholar/project/${id}`} title="Settings">
            <Rows>
              <Row icon="document-text-outline" title="Title and question" onPress={() => edit(project)} />
              <Row icon="school-outline" title="Course" hint={state.courses.find((c) => c.id === project.courseId)?.code ?? 'None'} onPress={() => setSheet('course')} />
              <Row
                icon="archive-outline"
                title={project.archived ? 'Bring it back' : 'Archive it'}
                onPress={() => {
                  research.updateProject(id, { archived: !project.archived });
                  router.dismissTo('/research' as Href);
                }}
              />
              <Row icon="trash-outline" title="Delete project" onPress={remove} />
            </Rows>
          </Layer>
          <BottomSheet
            visible={sheet === 'words'}
            onDismiss={close}
            title="Title and question"
            primary={{
              label: 'Save',
              onPress: () => {
                research.updateProject(id, { title: title.trim() || project.title, question: question.trim() });
                close();
              },
            }}
          >
            <TextField label="Title" value={title} onChangeText={setTitle} />
            <TextField label="Question" value={question} onChangeText={setQuestion} multiline />
          </BottomSheet>
          <PickSheet
            visible={sheet === 'course'}
            title="Which course is it for?"
            options={[{ key: NONE, label: 'None' }, ...state.courses.map((c) => ({ key: c.id, label: `${c.code}, ${c.title}` }))]}
            value={project.courseId ?? NONE}
            onPick={(c) => research.updateProject(id, { courseId: c || undefined })}
            onDismiss={close}
          />
        </>
      )}
    </WithProject>
  );
}
