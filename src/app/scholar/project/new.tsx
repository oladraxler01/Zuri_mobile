import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, TextLink } from '@/components/layers';
import { Choices } from '@/components/ui/choices';
import { useAcademic } from '@/context/academic-context';
import { useResearch } from '@/context/research-context';
import { BottomSheet, Button, TextField } from '@/theme';

/** One question starts a project. A shorter title and a course are optional. */
export default function NewProjectScreen() {
  const { createProject } = useResearch();
  const { state } = useAcademic();
  const [question, setQuestion] = useState('');
  const [title, setTitle] = useState('');
  const [courseId, setCourseId] = useState<string | null>(null);
  const [more, setMore] = useState(false);

  const start = () => {
    const q = question.trim();
    if (!q) return;
    const id = createProject({ title: title.trim() || q, question: q, courseId: courseId ?? undefined, keywords: [] });
    // Straight on to finding papers; going back lands in the project.
    router.replace(`/scholar/project/${id}` as Href);
    router.push({ pathname: '/scholar/search', params: { q, projectId: id } } as unknown as Href);
  };

  return (
    <>
      <Layer
        leave="close"
        leaveTo="/research"
        title="What’s your question?"
        footer={
          <>
            <Button label="Start" disabled={!question.trim()} onPress={start} block />
            <TextLink center label="Add title or course" onPress={() => setMore(true)} />
          </>
        }
      >
        <TextField label="Your question" value={question} onChangeText={setQuestion} placeholder="e.g. Does spaced practice improve results?" multiline autoFocus />
      </Layer>
      <BottomSheet visible={more} onDismiss={() => setMore(false)} title="Title and course" primary={{ label: 'Done', onPress: () => setMore(false) }}>
        <TextField label="Short title" value={title} onChangeText={setTitle} placeholder="Uses your question if empty" />
        <Choices label="Course" options={[{ key: null as string | null, label: 'None' }, ...state.courses.map((c) => ({ key: c.id as string | null, label: c.code }))]} value={courseId} onChange={setCourseId} />
      </BottomSheet>
    </>
  );
}
