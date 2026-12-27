import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Statement, TextLink } from '@/components/layers';
import { formatSize } from '@/components/materials/material-card';
import { Choices } from '@/components/ui/choices';
import { FEATURES } from '@/constants/features';
import { useAcademic } from '@/context/academic-context';
import { useMaterials } from '@/context/materials-context';
import { useSchoolWords } from '@/context/school-words-context';
import { isBackendConfigured } from '@/services/lecture-api';
import { BottomSheet, Button, Text } from '@/theme';
import { MATERIAL_CATEGORIES, type MaterialCategory, type MaterialVisibility } from '@/types/material';
import { chooseFile, type ChosenFile } from '@/utils/pick-material';

function guessCategory(name: string): MaterialCategory {
  const n = name.toLowerCase();
  if (/past|pq|exam|question/.test(n)) return 'past-questions';
  if (/slide|ppt|lecture/.test(n)) return 'slides';
  return 'notes';
}

/** Upload: choose a file, say which course it's for, done. Type and sharing are behind "More options". */
export default function UploadScreen() {
  const words = useSchoolWords();
  const p = useLocalSearchParams<{ uri?: string; name?: string; mimeType?: string; size?: string; courseId?: string }>();
  const { state } = useAcademic();
  const { addMaterial } = useMaterials();
  const [file, setFile] = useState<ChosenFile | null>(p.uri ? { uri: p.uri, name: p.name || 'Document', mimeType: p.mimeType || undefined, size: Number(p.size) || undefined } : null);
  const [courseId, setCourseId] = useState(p.courseId || state.courses[0]?.id || '');
  const [category, setCategory] = useState<MaterialCategory | null>(null);
  const [visibility, setVisibility] = useState<MaterialVisibility>('private');
  const [more, setMore] = useState(false);
  const [problem, setProblem] = useState('');
  const leave = () => leaveLayer('/materials');

  const choose = async () => {
    setProblem('');
    try {
      const chosen = await chooseFile();
      if (chosen) setFile(chosen);
    } catch {
      setProblem('Your files didn’t open. Try again.');
    }
  };

  if (!file) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={<Button label="Choose a file" onPress={choose} block />}>
        <Mark icon="cloud-upload-outline" />
        <Statement>What are you adding?</Statement>
        <Text variant="title-2" color="text-muted">
          Notes, slides or past questions, as a PDF or text file.
        </Text>
        {!!problem && <Text color="danger">{problem}</Text>}
      </Layer>
    );
  }

  const course = state.courses.find((c) => c.id === courseId);
  const type = category ?? guessCategory(file.name);
  const save = () => {
    const id = addMaterial({
      uri: file.uri,
      name: file.name,
      mimeType: file.mimeType,
      sizeBytes: file.size,
      courseId: course?.id,
      courseCode: course?.code,
      courseTitle: course?.title,
      category: type,
      visibility,
    });
    router.replace(`/material/${id}` as Href);
  };

  return (
    <>
      <Layer
        leave="close"
        onLeave={leave}
        title={state.courses.length ? `Which ${words.course}?` : 'Ready to upload'}
        footer={
          <>
            <Button label="Upload" onPress={save} block />
            <TextLink center label="More options" onPress={() => setMore(true)} />
          </>
        }
      >
        <Text color="text-muted">{[file.name, formatSize(file.size)].filter(Boolean).join(' · ')}</Text>
        {state.courses.length > 0 && <Choices options={[...state.courses.map((c) => ({ key: c.id, label: c.code })), { key: '', label: 'None' }]} value={courseId} onChange={setCourseId} />}
        <TextLink label="Choose a different file" onPress={choose} />
        {!isBackendConfigured && <Text color="text-muted">The server that reads files isn’t connected in this build, so study results will be basic or examples. The file itself is saved.</Text>}
      </Layer>
      <BottomSheet visible={more} onDismiss={() => setMore(false)} title="Options" primary={{ label: 'Done', onPress: () => setMore(false) }}>
        <Choices label="Type" options={MATERIAL_CATEGORIES} value={type} onChange={setCategory} />
        {/* Every material is private until students can share with classmates. */}
        {FEATURES.classmates && (
          <Choices<MaterialVisibility>
            label="Who can see it"
            options={[
              { key: 'private', label: 'Only me' },
              { key: 'course', label: 'My classmates' },
            ]}
            value={visibility}
            onChange={setVisibility}
          />
        )}
      </BottomSheet>
    </>
  );
}
