import React, { useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { Layer, Rows, TextTabs } from '@/components/layers';
import { PaperRow } from '@/components/research/parts';
import { citingPapers, referencedPapers } from '@/services/scholar-api';
import { Text } from '@/theme';
import type { Paper } from '@/types/research';

/** Papers that came after this one, and the ones it built on. */
export default function RelatedScreen() {
  const { id, projectId } = useLocalSearchParams<{ id: string; projectId?: string }>();
  const [view, setView] = useState<'later' | 'earlier'>('later');
  const [lists, setLists] = useState<{ later?: Paper[]; earlier?: Paper[] }>({});
  useEffect(() => {
    let live = true;
    const put = (key: 'later' | 'earlier') => (papers: Paper[]) => live && setLists((l) => ({ ...l, [key]: papers }));
    citingPapers(id).then(put('later'), () => put('later')([]));
    referencedPapers(id).then(put('earlier'), () => put('earlier')([]));
    return () => {
      live = false;
    };
  }, [id]);
  const list = lists[view];
  return (
    <Layer leave="back" leaveTo={`/scholar/paper/${id}`} title="Similar papers">
      <TextTabs
        options={[
          { key: 'later', label: 'Built on it' },
          { key: 'earlier', label: 'It built on' },
        ]}
        value={view}
        onChange={setView}
      />
      {!list?.length && <Text color="text-muted">{list ? 'None found.' : 'Loading…'}</Text>}
      <Rows>{list?.map((p) => <PaperRow key={p.id} paper={p} projectId={projectId} />)}</Rows>
    </Layer>
  );
}
