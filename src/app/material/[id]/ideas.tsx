import React from 'react';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Statement } from '@/components/layers';
import { withMaterial } from '@/components/materials/with-material';
import { IdeaRunner } from '@/components/study/idea-runner';

export default withMaterial(function MaterialIdeasScreen({ material: m }) {
  const home = `/material/${m.id}`;
  const leave = () => leaveLayer(home);
  if (!m.analysis.concepts.length) {
    return (
      <Layer focus leave="close" onLeave={leave}>
        <Statement>No key ideas found in this file</Statement>
      </Layer>
    );
  }
  return (
    <IdeaRunner
      ideas={m.analysis.concepts.map((c) => ({ title: c.title, summary: c.summary }))}
      surface="summary"
      refId={m.serverId}
      onLeave={leave}
      onAsk={(idea) => router.push({ pathname: '/ask', params: { materialId: m.id, q: `Explain ${idea.title} simply, with an example.` } } as unknown as Href)}
      finish={{ label: 'Practise this', onPress: () => router.replace(`${home}/practise` as Href) }}
    />
  );
});
