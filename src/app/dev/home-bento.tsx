import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BentoHomeSkeleton, BentoHomeView, type BentoActions } from '@/components/home/bento-home';
import type { BentoHomeData } from '@/utils/home-bento';
import { Text, makeStyles } from '@/theme';

/** Development and preview builds set EXPO_PUBLIC_DIAGNOSTICS=1 (eas.json). */
const DIAGNOSTICS = __DEV__ || process.env.EXPO_PUBLIC_DIAGNOSTICS === '1';

const SAMPLE: BentoHomeData = {
  nextClass: {
    slotId: 's1',
    courseId: 'c1',
    courseCode: 'CSC 201',
    title: 'Data Structures',
    venue: 'Faculty Lab 2',
    startTime: '10:00 AM',
    when: 'in 25 min',
    inProgress: false,
  },
  readiness: { courseId: 'c1', courseCode: 'CSC 201', percent: 72, label: 'CSC 201 test in 6 days' },
  week: {
    minutes: 222,
    streak: 4,
    goalMinutes: 300,
    days: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((label, i) => ({ key: String(i), label, minutes: [30, 45, 20, 60, 40, 27, 0][i] })),
  },
  due: [
    { id: 'a1', title: 'Problem set 3', courseCode: 'MTH 201', when: 'Due Fri, 11:59 PM', days: 2, icon: 'document-text-outline' },
    { id: 'a2', title: 'Mid-semester test', courseCode: 'CSC 201', when: 'Starts Thu, 9:00 AM', days: 6, icon: 'calendar-outline' },
  ],
  weakTopic: { courseId: 'c1', courseCode: 'CSC 201', topic: 'Tabulation', percent: 39 },
  today: { classes: 2, todos: 4, courses: 'GET 203, CSC 201', pending: 0 },
};

const noop = () => {};
const ACTIONS: BentoActions = {
  startClass: noop, prepare: noop, joinOnline: noop, openCourse: noop, openStudyHistory: noop, openAssessment: noop,
  openPlan: noop, practise: noop, openRecap: noop, ask: noop, search: noop, notifications: noop, addTimetable: noop,
  uploadNotes: noop, addDeadline: noop, openStudy: noop, record: noop,
};

/** Preview of the Bento home with sample data (open /dev/home-bento). Dev and preview builds only. */
export default function HomeBentoPreview() {
  if (!DIAGNOSTICS) return <Redirect href="/" />;
  return <Preview />;
}

function Preview() {
  const styles = useStyles();
  const [mode, setMode] = useState<'full' | 'empty' | 'loading'>('full');
  const data: BentoHomeData =
    mode === 'empty'
      ? { nextClass: SAMPLE.nextClass, readiness: null, week: { ...SAMPLE.week, minutes: 0, streak: 0 }, due: [], weakTopic: null, today: null }
      : SAMPLE;
  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <View style={styles.bar}>
        {(['full', 'empty', 'loading'] as const).map((m) => (
          <Pressable key={m} onPress={() => setMode(m)} accessibilityRole="button" accessibilityState={{ selected: mode === m }} style={styles.tab}>
            <Text variant="caption" color={mode === m ? 'accent-text' : 'text-subtle'}>
              {m}
            </Text>
          </Pressable>
        ))}
      </View>
      {mode === 'loading' ? (
        <BentoHomeSkeleton />
      ) : (
        <BentoHomeView data={data} dateLabel="Friday, 18 December" greeting="Morning, Tolu" unread={2} actions={ACTIONS} bottomInset={32} />
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
  bar: { flexDirection: 'row', gap: t.space[2], paddingHorizontal: t.space[5] },
  tab: { minHeight: t.size['touch-target'], justifyContent: 'center', paddingHorizontal: t.space[2] },
}));
