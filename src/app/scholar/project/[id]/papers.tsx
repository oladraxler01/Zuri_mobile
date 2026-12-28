import React from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, Rows } from '@/components/layers';
import { findPapers, PaperRow, WithProject } from '@/components/research/parts';

export default function ProjectPapersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <WithProject id={id} needsPapers={1}>
      {(project, papers) => (
        <Layer leave="back" leaveTo={`/scholar/project/${id}`} title="Papers" actions={[{ icon: 'add', label: 'Find more papers', onPress: () => findPapers(project) }]}>
          <Rows>
            {papers.map((p) => (
              <PaperRow key={p.id} paper={p} projectId={id} />
            ))}
          </Rows>
        </Layer>
      )}
    </WithProject>
  );
}
