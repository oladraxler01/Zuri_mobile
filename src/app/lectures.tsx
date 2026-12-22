import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, ScrollView, TextInput, StatusBar } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useZuriFonts } from '@/hooks/use-zuri-fonts';
import { useLectures } from '@/context/lectures-context';
import { useAcademic } from '@/context/academic-context';
import { LectureCard } from '@/components/lecture/lecture-card';
import { EmptyState } from '@/components/states/state-view';
import { SkeletonCard } from '@/components/states/loading';
import type { Lecture } from '@/types/lecture';
import { makeStyles, useTheme } from '@/theme';

function matches(lecture: Lecture, q: string) {
  const a = lecture.analysis;
  const haystack = [
    lecture.courseCode,
    lecture.courseTitle,
    a?.title,
    a?.summary,
    ...(a?.concepts.map((c) => c.title) ?? []),
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
  return haystack.includes(q);
}

const UNSORTED = '__unsorted';

/** All recorded lectures, newest first, with search and course filter. */
export default function LectureArchiveScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ courseId?: string }>();
  const [fontsLoaded] = useZuriFonts();
  const { lectures, loaded } = useLectures();
  const { state } = useAcademic();
  const [query, setQuery] = useState('');
  const [courseFilter, setCourseFilter] = useState<string | null>(params.courseId ?? null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lectures
      .filter((l) => !courseFilter || (courseFilter === UNSORTED ? !isSorted(l.courseId) : l.courseId === courseFilter))
      .filter((l) => !q || matches(l, q))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [lectures, query, courseFilter]);

  const coursesWithLectures = state.courses.filter((c) => lectures.some((l) => l.courseId === c.id));
  // Quick recordings not put into a course yet (or whose course was removed).
  const isSorted = (courseId?: string) => !!courseId && state.courses.some((c) => c.id === courseId);
  const unsortedCount = lectures.filter((l) => !isSorted(l.courseId)).length;

  if (!fontsLoaded) return <View style={styles.container} />;

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <View style={styles.topBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as Href))}
          hitSlop={10}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
        <Text style={styles.topTitle}>Lecture archive</Text>
        <Pressable
          onPress={() => router.push('/lecture-recording' as Href)}
          hitSlop={10}
          accessibilityLabel="Record a lecture"
        >
          <Ionicons name="mic-outline" size={22} color={colors.text} />
        </Pressable>
      </View>

      <KeyboardAwareScrollView bottomOffset={24} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <Text style={styles.count}>
          {lectures.length} {lectures.length === 1 ? 'lecture' : 'lectures'} recorded
        </Text>

        {lectures.length > 0 && (
          <>
            <View style={styles.search}>
              <Ionicons name="search" size={16} color={colors['text-subtle']} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search by course, topic or concept"
                placeholderTextColor={colors['text-subtle']}
                value={query}
                onChangeText={setQuery}
              />
            </View>

            {(coursesWithLectures.length > 1 || unsortedCount > 0) && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                <Chip label="All" on={!courseFilter} onPress={() => setCourseFilter(null)} />
                {coursesWithLectures.map((c) => (
                  <Chip key={c.id} label={c.code} on={courseFilter === c.id} onPress={() => setCourseFilter(c.id)} />
                ))}
                {unsortedCount > 0 && (
                  <Chip label={`Unsorted (${unsortedCount})`} on={courseFilter === UNSORTED} onPress={() => setCourseFilter(UNSORTED)} />
                )}
              </ScrollView>
            )}
          </>
        )}

        {!loaded ? (
          <View style={{ gap: 10 }}>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </View>
        ) : lectures.length === 0 ? (
          <EmptyState
            icon="mic-outline"
            title="No lectures yet"
            message="Record your first lecture and it will appear here with its transcript, notes and questions."
            primary={{ label: 'Record a lecture', icon: 'mic', onPress: () => router.push('/lecture-recording' as Href) }}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            compact
            icon="search-outline"
            title="No matches"
            message={`Nothing matches “${query.trim()}”${courseFilter ? ' in this course' : ''}.`}
            secondary={{ label: 'Clear search', onPress: () => { setQuery(''); setCourseFilter(null); } }}
          />
        ) : (
          <View style={{ gap: 10 }}>
            {filtered.map((l) => (
              <LectureCard key={l.id} lecture={l} />
            ))}
          </View>
        )}
      </KeyboardAwareScrollView>
    </SafeAreaView>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const styles = useStyles();
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, on && styles.chipOn]}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
    >
      <Text style={[styles.chipText, on && { color: colors['on-primary'] }]}>{label}</Text>
    </Pressable>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: t.space[5],
    borderBottomWidth: 1,
    borderBottomColor: t.colors.border,
  },
  topTitle: { ...t.type.subhead, color: t.colors.text },
  scroll: { padding: t.space[5], paddingBottom: t.space[12], maxWidth: 640, width: '100%', alignSelf: 'center' },
  count: { ...t.type.caption, color: t.colors['text-subtle'], marginBottom: t.space[3] },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    height: 44,
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    backgroundColor: t.colors['surface-raised'],
    paddingHorizontal: t.space[4],
    marginBottom: t.space[3],
  },
  searchInput: { ...t.type.footnote, flex: 1, color: t.colors.text },
  chips: { gap: t.space[2], paddingBottom: t.space[4] },
  chip: {
    borderWidth: 1,
    borderColor: t.colors.border,
    borderRadius: t.radius.full,
    paddingHorizontal: t.space[4],
    paddingVertical: t.space[2],
    backgroundColor: t.colors['surface-raised'],
  },
  chipOn: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
  chipText: { ...t.type.caption, color: t.colors.text },
  empty: { alignItems: 'center', paddingVertical: 40, paddingHorizontal: t.space[4] },
  emptyIcon: {
    width: 64,
    height: 64,
    borderRadius: t.radius.full,
    backgroundColor: t.colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: t.space[4],
  },
  emptyTitle: { ...t.type['title-2'], color: t.colors.text, marginBottom: t.space[2] },
  emptyText: { ...t.type.callout,
    color: t.colors['text-muted'],
    textAlign: 'center',
    marginBottom: t.space[5],
  },
  emptyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: t.space[2],
    height: 50,
    borderRadius: t.radius.md,
    backgroundColor: t.colors.primary,
    paddingHorizontal: t.space[6],
  },
  emptyBtnText: { ...t.type.subhead, color: t.colors['on-primary'] },
  noMatch: { ...t.type.footnote, color: t.colors['text-subtle'], textAlign: 'center', marginTop: t.space[6] },
}));
