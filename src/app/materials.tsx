import React, { useEffect, useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, Mark, TextLink, Rows } from '@/components/layers';
import { MaterialCard } from '@/components/materials/material-card';
import { useAcademic } from '@/context/academic-context';
import { useMaterials } from '@/context/materials-context';
import { BottomSheet, Button, Chip, Skeleton, Text } from '@/theme';
import { MATERIAL_CATEGORIES, type MaterialCategory } from '@/types/material';
import { pickAndUploadMaterial } from '@/utils/pick-material';
import { View } from 'react-native';

/** Everything uploaded: pinned first, then newest. Filters are one tap away. */
export default function MaterialsScreen() {
  const params = useLocalSearchParams<{ courseId?: string; upload?: string }>();
  const { state } = useAcademic();
  const { materials, loaded } = useMaterials();
  const [course, setCourse] = useState<string | null>(params.courseId || null);
  const [category, setCategory] = useState<MaterialCategory | null>(null);
  const [byName, setByName] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const add = () => router.push('/material/new' as Href);

  useEffect(() => {
    if (params.upload === '1') pickAndUploadMaterial(params.courseId);
  }, []);

  const list = materials
    .filter((m) => (!course || m.courseId === course) && (!category || m.category === category))
    .sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        (byName ? (a.analysis?.title ?? a.name).localeCompare(b.analysis?.title ?? b.name) : b.addedAt.localeCompare(a.addedAt)),
    );
  const courses = state.courses.filter((c) => materials.some((m) => m.courseId === c.id));
  const filters = [state.courses.find((c) => c.id === course)?.code, MATERIAL_CATEGORIES.find((c) => c.key === category)?.label].filter(Boolean).join(', ');

  if (loaded && !materials.length) {
    return (
      <Layer focus leave="back" footer={<Button label="Choose a file" onPress={add} block />}>
        <Mark icon="cloud-upload-outline" />
        <Text variant="title-1">Upload your first file</Text>
        <Text color="text-muted">Notes, slides or past questions.</Text>
      </Layer>
    );
  }
  return (
    <>
      <Layer
        leave="back"
        title="Materials"
        actions={[
          { icon: 'search-outline', label: 'Search', onPress: () => router.push('/search' as Href) },
          { icon: 'add', label: 'Upload a file', onPress: add },
        ]}
      >
        {!loaded && <Skeleton height={60} />}
        {materials.length > 1 && <TextLink label={filters ? `Only ${filters}. Change` : 'Filter'} onPress={() => setFiltering(true)} />}
        <Rows>
          {list.map((m) => (
            <MaterialCard key={m.id} m={m} />
          ))}
        </Rows>
        {loaded && !list.length && <Text color="text-muted">Nothing matches. Change the filter to see more.</Text>}
      </Layer>
      <BottomSheet
        visible={filtering}
        onDismiss={() => setFiltering(false)}
        title="Filter"
        primary={{ label: 'Done', onPress: () => setFiltering(false) }}
        secondary={{
          label: 'Clear',
          variant: 'text',
          onPress: () => {
            setCourse(null);
            setCategory(null);
            setByName(false);
            setFiltering(false);
          },
        }}
      >
        <Choices label="Course" options={[{ key: null, label: 'All' }, ...courses.map((c) => ({ key: c.id as string | null, label: c.code }))]} value={course} onChange={setCourse} />
        <Choices label="Type" options={[{ key: null, label: 'All' }, ...MATERIAL_CATEGORIES.map((c) => ({ key: c.key as MaterialCategory | null, label: c.label }))]} value={category} onChange={setCategory} />
        <Choices label="Order" options={[{ key: 'new', label: 'Newest first' }, { key: 'name', label: 'A to Z' }]} value={byName ? 'name' : 'new'} onChange={(k) => setByName(k === 'name')} />
      </BottomSheet>
    </>
  );
}

function Choices<K extends string | null>({ label, options, value, onChange }: { label: string; options: { key: K; label: string }[]; value: K; onChange: (k: K) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Text variant="footnote" color="text-muted">
        {label}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => (
          <Chip key={String(o.key)} label={o.label} role="radio" selected={o.key === value} onPress={() => onChange(o.key)} />
        ))}
      </View>
    </View>
  );
}
