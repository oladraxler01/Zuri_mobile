import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, leaveLayer, Statement } from '@/components/layers';
import { useMaterials } from '@/context/materials-context';
import { useOpened } from '@/services/home-memory';
import { Button } from '@/theme';
import type { Material, MaterialAnalysis } from '@/types/material';

export type ReadMaterial = Material & { analysis: MaterialAnalysis };

/** The file a layer is about, once Zuri has read it. */
export function withMaterial(Screen: React.ComponentType<{ material: ReadMaterial }>) {
  return function MaterialLayer() {
    const { id } = useLocalSearchParams<{ id: string }>();
    const { getMaterial, loaded } = useMaterials();
    const material = getMaterial(id);
    useOpened('material', material?.id);
    if (!loaded) return <Layer leave="back" />;
    if (!material?.analysis) return <MaterialGone />;
    return <Screen material={material as ReadMaterial} />;
  };
}

export function MaterialGone() {
  const back = () => leaveLayer('/materials');
  return (
    <Layer focus leave="back" onLeave={back} footer={<Button label="Go back" onPress={back} block />}>
      <Statement>This file isn’t here any more</Statement>
    </Layer>
  );
}
