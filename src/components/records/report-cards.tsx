import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { ListTile, Tile } from '@/components/bento';
import { Chip, makeStyles, Skeleton, StateView, Text } from '@/theme';
import { useLoaded } from '@/hooks/use-loaded';
import { termName, type ReportCard } from '@/services/records-api';

/** The report cards a school published, one term at a time. For the student and their parent. */
export function ReportCards({ cacheKey, load }: { cacheKey: string | null; load: () => Promise<ReportCard[]> }) {
  const styles = useStyles();
  const { data, error, loading, reload } = useLoaded(cacheKey, load);
  const [picked, setPicked] = useState('');
  if (loading) return <Skeleton height={220} rounded="lg" />;
  if (error) return <StateView kind="error" body={error} actionLabel="Try again" onAction={reload} />;
  if (!data?.length) return <StateView kind="empty" icon="ribbon-outline" title="No report card yet" body="It shows here when the school publishes the term’s results." />;
  const card = data.find((c) => c.id === picked) ?? data[0];
  return (
    <>
      {data.length > 1 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.terms}>
          {data.map((c) => (
            <Chip key={c.id} role="radio" label={`${termName(c.term)}, ${c.session}`} selected={c.id === card.id} onPress={() => setPicked(c.id)} />
          ))}
        </ScrollView>
      )}
      <Tile tone="inverse">
        <Text variant="eyebrow" color="accent">
          {`${termName(card.term)} · ${card.session}`.toUpperCase()}
        </Text>
        <Text variant="title-1" color="text-on-inverse">
          {card.average === null ? 'Not all in yet' : `Average ${card.average}`}
        </Text>
        <Text variant="footnote" color="text-on-inverse-muted">
          {[card.class_name, card.school].filter(Boolean).join(' · ')}
        </Text>
      </Tile>
      <ListTile index={2} title="Subjects">
        {card.subjects.map((s) => (
          <View
            key={s.code}
            style={styles.row}
            accessible
            accessibilityLabel={`${s.title}: ${s.total === null ? 'not complete' : `${s.total}, ${[s.grade, s.word].filter(Boolean).join(', ')}`}`}
          >
            <View style={{ flex: 1 }}>
              <Text variant="subhead">{s.title}</Text>
              <Text variant="caption" color="text-subtle">
                {[...card.components.map((c, i) => `${c.name} ${s.scores[i] ?? '–'}/${c.max}`), s.class_average === null ? null : `Class average ${s.class_average}`].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <View style={styles.mark}>
              <Text variant="headline">{s.total ?? '–'}</Text>
              {!!s.grade && (
                <Text variant="caption" color="text-muted">
                  {s.grade}
                </Text>
              )}
            </View>
          </View>
        ))}
      </ListTile>
      {(card.teacher_note || card.head_note) && (
        <ListTile index={3} title="Comments">
          {([['Class teacher', card.teacher_note], ['Head of school', card.head_note]] as const).map(([who, words]) =>
            words ? (
              <View key={who}>
                <Text variant="caption" color="text-subtle">
                  {who}
                </Text>
                <Text variant="callout">{words}</Text>
              </View>
            ) : null
          )}
        </ListTile>
      )}
    </>
  );
}

const useStyles = makeStyles((t) => ({
  terms: { gap: t.space[2] },
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], minHeight: t.size['touch-target'] },
  mark: { alignItems: 'flex-end', minWidth: 48 },
}));
