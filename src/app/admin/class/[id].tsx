import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { BentoScreen } from '@/components/bento';
import { ClassResults } from '@/components/records/class-results';

/** One class's results, for the people who run the school. */
export default function SchoolClassScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  return (
    <BentoScreen back backTo="/admin/classes" eyebrow="Results" title={name || 'Class'} edges={['top', 'bottom']}>
      <ClassResults classId={id} />
    </BentoScreen>
  );
}
