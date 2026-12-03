import React, { useMemo } from 'react';
import { View, Pressable, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useLectures } from '@/context/lectures-context';
import { buildDailyRecap, formatDueDate } from '@/utils/daily-recap';
import { localDateKey } from '@/utils/planner';
import { makeStyles, useTheme, Text } from '@/theme';

/**
 * Daily recap: every class from one day (recorded in person or taken online),
 * its key points, and all the to-dos lecturers gave. Opened from Home or the
 * evening "Your day in class" notification (?date=YYYY-MM-DD, default today).
 */
export default function DailyRecapScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ date?: string }>();
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : localDateKey(new Date());
  const { lectures } = useLectures();
  const recap = useMemo(() => buildDailyRecap(lectures, date), [lectures, date]);

  const [y, m, d] = date.split('-').map(Number);
  const label = new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
  const isToday = date === localDateKey(new Date());

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <View style={styles.topBar}>
        <Pressable
          onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as Href))}
          hitSlop={10}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.eyebrow}>{isToday ? 'TODAY IN CLASS' : 'YOUR DAY IN CLASS'}</Text>
        <Text style={styles.title}>{label}</Text>
        <Text style={styles.sub}>
          {recap.classes.length
            ? `${recap.classes.length} ${recap.classes.length === 1 ? 'class' : 'classes'} · ${recap.todos.length} ${recap.todos.length === 1 ? 'to-do' : 'to-dos'}`
            : 'No class notes for this day yet.'}
          {recap.pending ? ` · ${recap.pending} still being made` : ''}
        </Text>

        {recap.todos.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>To-dos from your lecturers</Text>
            {recap.todos.map((t, i) => (
              <Pressable
                key={`${t.lectureId}-${i}`}
                style={styles.todoRow}
                onPress={() => router.push(`/lecture/${t.lectureId}` as Href)}
                accessibilityRole="button"
              >
                <Ionicons name="checkbox-outline" size={18} color={colors['accent-text']} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.body}>{t.text}</Text>
                  <Text style={styles.meta}>
                    {t.courseCode}
                    {t.dueDate ? ` · due ${formatDueDate(t.dueDate)}` : ''}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {recap.classes.map((c) => (
          <Pressable
            key={c.lectureId}
            style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}
            onPress={() => router.push(`/lecture/${c.lectureId}` as Href)}
            accessibilityRole="button"
            accessibilityLabel={`${c.courseCode}: ${c.title}`}
          >
            <View style={styles.classHead}>
              <Text style={styles.code}>{c.courseCode}</Text>
              <Text style={styles.meta}>
                {c.time}
                {c.online ? ' · online' : ''}
              </Text>
            </View>
            <Text style={styles.cardTitle}>{c.title}</Text>
            {c.keyPoints.map((k, i) => (
              <View key={i} style={styles.pointRow}>
                <Text style={styles.bullet}>•</Text>
                <Text style={[styles.body, { flex: 1 }]}>{k}</Text>
              </View>
            ))}
            <Text style={styles.link}>Open notes, transcript and quiz →</Text>
          </Pressable>
        ))}

        {!recap.classes.length && !recap.pending && (
          <View style={styles.card}>
            <Text style={styles.body}>
              Record a lecture, or take notes on an online class from Zuri on your computer, and your day’s recap appears here.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  topBar: { height: 52, justifyContent: 'center', paddingHorizontal: t.space[5] },
  scroll: { padding: t.space[5], paddingBottom: t.space[12], gap: t.space[4] },
  eyebrow: { ...t.type.eyebrow, color: t.colors['accent-text'] },
  title: { ...t.type['title-1'], color: t.colors.text },
  sub: { ...t.type.callout, color: t.colors['text-muted'] },
  card: {
    backgroundColor: t.colors['surface-raised'],
    borderRadius: t.radius.lg,
    borderWidth: 1,
    borderColor: t.colors.border,
    padding: t.space[4],
    gap: t.space[2],
  },
  cardTitle: { ...t.type.headline, color: t.colors.text },
  classHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  code: { ...t.type.eyebrow, color: t.colors.text },
  body: { ...t.type.body, color: t.colors.text },
  meta: { ...t.type.footnote, color: t.colors['text-muted'] },
  todoRow: { flexDirection: 'row', gap: t.space[2], alignItems: 'flex-start', paddingVertical: t.space[1] },
  pointRow: { flexDirection: 'row', gap: t.space[2] },
  bullet: { ...t.type.body, color: t.colors['accent-text'] },
  link: { ...t.type.subhead, color: t.colors['accent-text'], marginTop: t.space[1] },
}));
