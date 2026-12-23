import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLecturer } from '@/context/lecturer-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { ScreenShell, Grid } from '@/components/dashboard';
import { EmptyState } from '@/components/states/state-view';
import { useSchoolWords } from '@/context/school-words-context';
import { codeAndLevel } from '@/utils/school-words';
import { makeStyles, useTheme } from '@/theme';

/** Courses the lecturer teaches. */
export default function LecturerCoursesScreen() {
  const words = useSchoolWords();
  const styles = useStyles();
  const { colors } = useTheme();
  const { courses } = useLecturer();
  const { lectures } = useLectures();
  const { materials } = useMaterials();

  return (
    <ScreenShell
      eyebrow="TEACHING"
      title={`Your ${words.courses}`}
      right={
        <Pressable style={styles.manage} onPress={() => router.push('/onboarding/lecturer-setup' as Href)}>
          <Ionicons name="create-outline" size={16} color={colors['on-primary']} />
          <Text style={styles.manageText}>Manage</Text>
        </Pressable>
      }
    >
      {courses.length === 0 ? (
        <EmptyState
          icon="library-outline"
          title={`No ${words.courses} yet`}
          message={`Add the ${words.courses} you teach to record ${words.lectures} and see class insights.`}
          primary={{ label: `Add ${words.courses}`, onPress: () => router.push('/onboarding/lecturer-setup' as Href) }}
        />
      ) : (
        <Grid min={300}>
          {courses.map((c) => {
            const recorded = lectures.filter((l) => l.courseId === c.id).length;
            const mats = materials.filter((m) => m.courseId === c.id).length;
            return (
              <Pressable
                key={c.id}
                style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
                onPress={() => router.push(`/teach/course/${c.id}` as Href)}
                accessibilityRole="button"
              >
                <View style={styles.cardTop}>
                  <Text style={styles.code}>
                    {codeAndLevel(c.code, c.level, words)}
                  </Text>
                  <Ionicons name="chevron-forward" size={18} color={colors['text-subtle']} />
                </View>
                <Text style={styles.title}>{c.title}</Text>
                {c.synced === false && <Text style={styles.unsynced}>Not saved to your account yet</Text>}
                <Text style={styles.meta}>
                  {c.slots.length ? c.slots.map((s) => `${s.day} ${s.startTime} · ${s.venue}`).join('  |  ') : 'No weekly time set'}
                </Text>
                <View style={styles.stats}>
                  <Stat value={`${c.cohortSize}`} label="students" />
                  <Stat value={`${recorded}`} label={words.lectures} />
                  <Stat value={`${mats}`} label="materials" />
                </View>
              </Pressable>
            );
          })}
        </Grid>
      )}
    </ScreenShell>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  const styles = useStyles();
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  manage: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], backgroundColor: t.colors.primary, borderRadius: t.radius.full, paddingHorizontal: t.space[4], paddingVertical: t.space[2] },
  manageText: { ...t.type.caption, color: t.colors['on-primary'] },
  card: { backgroundColor: t.colors['surface-raised'], borderRadius: t.radius.lg, padding: t.space[4] , boxShadow: t.shadows.card },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { ...t.type.caption, color: t.colors['accent-text'] },
  title: { ...t.type['title-2'], color: t.colors.text, marginTop: t.space[1] },
  unsynced: { ...t.type.caption, color: t.colors['accent-text'], marginTop: 2 },
  meta: { ...t.type.caption, color: t.colors['text-subtle'], marginTop: t.space[1] },
  stats: { flexDirection: 'row', marginTop: t.space[4], paddingTop: t.space[3], borderTopWidth: 1, borderTopColor: t.colors.border },
  statValue: { ...t.type['title-2'], color: t.colors.text },
  statLabel: { ...t.type.caption, color: t.colors['text-subtle'] },
}));
