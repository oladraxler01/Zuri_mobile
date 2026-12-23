import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { BentoScreen } from '@/components/bento';
import { ClassResults } from '@/components/records/class-results';

/** A teacher enters one class's scores. */
export default function MarkClassScreen() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  return (
    <BentoScreen back backTo="/teach/results" eyebrow="Results" title={name || 'Class'} edges={['top', 'bottom']}>
      <ClassResults classId={id} />
    </BentoScreen>
  );
}
