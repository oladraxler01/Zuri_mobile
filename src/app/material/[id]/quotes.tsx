import React from 'react';
import { Layer, Row, Rows } from '@/components/layers';
import { withMaterial } from '@/components/materials/with-material';
import { Text } from '@/theme';

/** Lines from the file worth quoting, with where they are. */
export default withMaterial(function MaterialQuotesScreen({ material: m }) {
  return (
    <Layer leave="back" leaveTo={`/material/${m.id}`} label={m.courseCode} title="Useful quotes">
      {m.analysis.passages.length ? (
        <Rows>
          {m.analysis.passages.map((p) => (
            <Row key={p.id} title={p.text} hint={`${m.analysis.title}, ${p.location}`} />
          ))}
        </Rows>
      ) : (
        <Text color="text-muted">No passages were found in this file.</Text>
      )}
    </Layer>
  );
});
