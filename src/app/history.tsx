import React from 'react';
import { router } from 'expo-router';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { useHistory } from '@/hooks/use-history';
import { clearHistory } from '@/services/home-memory';
import { Text } from '@/theme';
import { formatLectureDate } from '@/utils/time';

/** The lectures, files and courses opened last on this phone. */
export default function HistoryScreen() {
  const history = useHistory();
  return (
    <Layer leave="back" title="History">
      {history.length ? (
        <>
          <Rows>
            {history.map((h) => (
              <Row key={h.key} icon={h.icon} title={h.title} hint={formatLectureDate(h.at)} onPress={() => router.push(h.href)} />
            ))}
          </Rows>
          <TextLink label="Clear history" tone="text-muted" onPress={clearHistory} />
        </>
      ) : (
        <Text color="text-muted">The lectures, files and courses you open will be here.</Text>
      )}
    </Layer>
  );
}
