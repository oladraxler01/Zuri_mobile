import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NoteSection } from '@/types/lecture';
import { ReportAnswer } from '@/components/report-answer';
import { useSchoolWords } from '@/context/school-words-context';
import { useTabStyles } from './tab-styles';
import { makeStyles, useTheme } from '@/theme';

/** Structured lecture notes: headed sections of short points. */
export function NotesTab({ notes, refId }: { notes: NoteSection[]; refId?: string }) {
  const words = useSchoolWords();
  const t = useTabStyles();
  const styles = useStyles();
  const { colors } = useTheme();
  if (!notes.length) {
    return (
      <View style={t.empty}>
        <Ionicons name="reader-outline" size={28} color={colors['text-subtle']} />
        <Text style={t.emptyText}>No notes for this {words.lecture} yet.</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={t.scroll} showsVerticalScrollIndicator={false}>
      {notes.map((section, i) => (
        <View key={section.heading} style={styles.section}>
          <View style={styles.headingRow}>
            <Text style={styles.number}>{String(i + 1).padStart(2, '0')}</Text>
            <Text style={styles.heading}>{section.heading}</Text>
          </View>
          {section.points.map((point) => (
            <View key={point} style={styles.point}>
              <View style={styles.bullet} />
              <Text style={styles.pointText}>{point}</Text>
            </View>
          ))}
          <ReportAnswer text={[section.heading, ...section.points].join('\n')} surface="notes" refId={refId} />
        </View>
      ))}
    </ScrollView>
  );
}

const useStyles = makeStyles((t) => ({
  section: {
    marginBottom: t.space[6],
  },
  headingRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: t.space[3],
    marginBottom: t.space[3],
  },
  number: { ...t.type.caption,
    color: t.colors['accent-text'],
    fontVariant: ['tabular-nums'],
  },
  heading: { ...t.type['title-2'],
    flex: 1,
    color: t.colors.text,
  },
  point: {
    flexDirection: 'row',
    gap: t.space[3],
    paddingLeft: t.space[6],
    marginBottom: t.space[2],
  },
  bullet: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: t.colors.primary,
    marginTop: t.space[2],
  },
  pointText: { ...t.type.callout,
    flex: 1,
    color: t.colors['text-muted'],
  },
}));
