import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Segmented } from '@/components/ui/chip';
import { StatusBadge, type Status } from '@/components/dashboard';
import { EmptyState } from '@/components/states/state-view';
import { LEVEL_LABEL, type ConceptMastery, type MasteryLevel } from '@/utils/mastery';
import { activityFor, type ActivityItem } from '@/utils/activity';
import { formatLectureDate } from '@/utils/time';
import { makeStyles, useTheme } from '@/theme';

const LEVEL_STATUS: Record<MasteryLevel, Status | null> = { strong: 'good', developing: 'warning', weak: 'critical', new: null };

function LevelBadge({ level }: { level: MasteryLevel }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const s = LEVEL_STATUS[level];
  if (!s) {
    return (
      <View style={styles.newBadge}>
        <Ionicons name="ellipse-outline" size={11} color={colors['text-subtle']} />
        <Text style={styles.newBadgeText}>{LEVEL_LABEL.new}</Text>
      </View>
    );
  }
  return <StatusBadge status={s} label={LEVEL_LABEL[level]} />;
}

/** Strength map + full topic list for one course. */
export function CourseTopics({ concepts, onRecord, courseId }: { concepts: ConceptMastery[]; onRecord: () => void; courseId?: string }) {
  const styles = useStyles();
  const { colors } = useTheme();
  const [view, setView] = useState<'map' | 'all'>('map');

  if (!concepts.length) {
    return (
      <EmptyState
        compact
        icon="git-network-outline"
        title="No topics yet"
        message="Topics come from your recorded lectures and uploaded materials. Record a class or upload notes to build this course’s map."
        primary={{ label: 'Record a lecture', icon: 'mic', onPress: onRecord }}
      />
    );
  }

  const counts = (['strong', 'developing', 'weak', 'new'] as MasteryLevel[]).map((l) => ({
    level: l,
    n: concepts.filter((c) => c.level === l).length,
  }));
  const weakest = concepts.find((c) => c.level === 'weak') ?? concepts.find((c) => c.level === 'developing') ?? concepts.find((c) => c.level === 'new');
  const practise = (c: ConceptMastery) =>
    router.push({ pathname: '/study/session', params: { concept: c.concept, courseId: courseId ?? '' } } as any);

  return (
    <View style={{ gap: 12 }}>
      <Segmented<'map' | 'all'>
        options={[
          { key: 'map', label: 'Strength map' },
          { key: 'all', label: `All topics · ${concepts.length}` },
        ]}
        value={view}
        onChange={setView}
      />

      {view === 'map' ? (
        <>
          <View style={styles.summary}>
            {counts.map((c) => (
              <View key={c.level} style={styles.summaryCell}>
                <Text style={styles.summaryN}>{c.n}</Text>
                <Text style={styles.summaryL}>{LEVEL_LABEL[c.level]}</Text>
              </View>
            ))}
          </View>

          {weakest && (
            <Pressable style={styles.practise} onPress={() => practise(weakest)}>
              <Ionicons name="flash-outline" size={18} color={colors['on-primary']} />
              <Text style={styles.practiseText}>Practise {weakest.concept}</Text>
            </Pressable>
          )}

          <View style={styles.grid}>
            {concepts.map((c) => (
              <Pressable key={c.concept} style={styles.tile} onPress={() => practise(c)} accessibilityRole="button">
                <View style={styles.tileTop}>
                  <Text style={styles.tileTitle} numberOfLines={2}>
                    {c.concept}
                  </Text>
                  {c.flagged && <Ionicons name="flag" size={13} color={colors.danger} accessibilityLabel="Flagged to revisit" />}
                </View>
                <LevelBadge level={c.level} />
                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${c.score ?? 0}%` }]} />
                </View>
                <Text style={styles.tileMeta}>
                  {c.score === null ? 'Answer questions to measure' : `${c.score}% · ${c.attempts} answers`}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text style={styles.note}>
            Levels come from your recent quiz answers and flashcards on each topic (newer answers count more). Tap a topic to practise it.
          </Text>
        </>
      ) : (
        <View style={styles.card}>
          {concepts.map((c, i) => (
            <View key={c.concept} style={[styles.topic, i > 0 && styles.topicBorder]}>
              <View style={styles.topicHead}>
                <Text style={styles.topicTitle}>{c.concept}</Text>
                <LevelBadge level={c.level} />
              </View>
              {!!c.summary && <Text style={styles.topicSummary}>{c.summary}</Text>}
              <View style={styles.sources}>
                {c.sources.map((s) => (
                  <Pressable
                    key={s.id}
                    style={styles.source}
                    onPress={() => router.push((s.kind === 'lecture' ? `/lecture/${s.id}` : `/material/${s.id}`) as Href)}
                  >
                    <Ionicons name={s.kind === 'lecture' ? 'mic-outline' : 'document-text-outline'} size={12} color={colors['accent-text']} />
                    <Text style={styles.sourceText} numberOfLines={1}>
                      {s.title}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

/** Activity history for a course (or everything when courseId is omitted). */
export function ActivityList({ items }: { items: ActivityItem[] }) {
  const styles = useStyles();
  const { colors } = useTheme();
  if (!items.length) {
    return <EmptyState compact icon="time-outline" title="No activity yet" message="Recordings, uploads, quizzes and flashcards will show up here." />;
  }
  let lastDay = '';
  return (
    <View style={styles.card}>
      {items.slice(0, 60).map((it) => {
        const day = new Date(it.at).toDateString();
        const showDay = day !== lastDay;
        lastDay = day;
        return (
          <View key={it.id}>
            {showDay && <Text style={styles.day}>{formatLectureDate(it.at).replace(/,.*$/, '')}</Text>}
            <Pressable
              style={styles.act}
              disabled={!it.href}
              onPress={() => it.href && router.push(it.href as Href)}
              accessibilityRole={it.href ? 'button' : 'text'}
            >
              <View style={styles.actIcon}>
                <Ionicons name={it.icon} size={16} color={colors.text} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.actTitle}>{it.title}</Text>
                {!!it.detail && <Text style={styles.actDetail}>{it.detail}</Text>}
              </View>
              <Text style={styles.actTime}>{new Date(it.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

export { activityFor };

const useStyles = makeStyles((t) => ({
  summary: { flexDirection: 'row', backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, paddingVertical: t.space[3] , boxShadow: t.shadows.card },
  summaryCell: { flex: 1, alignItems: 'center' },
  summaryN: { ...t.type['title-2'], color: t.colors.text },
  summaryL: { ...t.type.caption, color: t.colors['text-subtle'], textAlign: 'center' },
  practise: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: t.space[2], height: 48, borderRadius: t.radius.lg, backgroundColor: t.colors.primary },
  practiseText: { ...t.type.subhead, color: t.colors['on-primary'] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[3] },
  tile: { flexBasis: '47%', flexGrow: 1, backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[3], gap: t.space[2] , boxShadow: t.shadows.card },
  tileTop: { flexDirection: 'row', gap: t.space[2], alignItems: 'flex-start' },
  tileTitle: { ...t.type.subhead, flex: 1, color: t.colors.text },
  track: { height: 5, borderRadius: 3, backgroundColor: t.colors['surface-sunken'], overflow: 'hidden' },
  fill: { height: '100%', backgroundColor: t.colors.accent },
  tileMeta: { ...t.type.caption, color: t.colors['text-subtle'] },
  newBadge: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], alignSelf: 'flex-start', backgroundColor: t.colors['surface-sunken'], borderRadius: t.radius.full, paddingHorizontal: t.space[2], paddingVertical: 2 },
  newBadgeText: { ...t.type.caption, color: t.colors['text-subtle'] },
  note: { ...t.type.caption, color: t.colors['text-subtle'] },
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, paddingHorizontal: t.space[4] , boxShadow: t.shadows.card },
  topic: { paddingVertical: t.space[3], gap: t.space[2] },
  topicBorder: { borderTopWidth: 1, borderTopColor: t.colors.border },
  topicHead: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  topicTitle: { ...t.type.subhead, flex: 1, color: t.colors.text },
  topicSummary: { ...t.type.footnote, color: t.colors['text-muted'] },
  sources: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space[2] },
  source: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], backgroundColor: t.colors['surface-sunken'], borderRadius: t.radius.full, paddingHorizontal: t.space[2], paddingVertical: t.space[1], maxWidth: '100%' },
  sourceText: { ...t.type.caption, color: t.colors.text, flexShrink: 1 },
  day: { ...t.type.eyebrow, color: t.colors['text-subtle'], marginTop: t.space[4], marginBottom: 2 },
  act: { flexDirection: 'row', alignItems: 'center', gap: t.space[3], paddingVertical: t.space[3] },
  actIcon: { width: 32, height: 32, borderRadius: t.radius.md, backgroundColor: t.colors['surface-sunken'], alignItems: 'center', justifyContent: 'center' },
  actTitle: { ...t.type.subhead, color: t.colors.text },
  actDetail: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: 1 },
  actTime: { ...t.type.caption, color: t.colors['text-subtle'] },
}));
