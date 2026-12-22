import React, { useEffect, useMemo, useState } from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { useProgress } from '@/context/progress-context';
import { useFeed } from '@/context/feed-context';
import { PlanMessageCard } from '@/components/billing/plan-message-card';
import { MissingInfoPrompts } from '@/components/academic/missing-info';
import { FAB_CLEARANCE } from '@/components/record-fab';
import { openMeeting } from '@/utils/meeting-link';
import { buildBentoHome, greetingFor } from '@/utils/home-bento';
import { makeStyles, useTheme } from '@/theme';
import { BentoHomeSkeleton, BentoHomeView } from './bento-home';

/** The Bento home wired to the app's data (shown when the `home_bento` flag is on). */
export function BentoHomeScreen() {
  const styles = useStyles();
  const { scheme } = useTheme();
  const router = useRouter();
  const academic = useAcademic();
  const { state, weakTopics, studyStats } = academic;
  const { lectures, loaded: lecturesLoaded } = useLectures();
  const { materials } = useMaterials();
  const { assessments, hydrated: plannerHydrated } = usePlanner();
  const { events, loaded: progressLoaded } = useProgress();
  const feed = useFeed();

  // Re-draw every 30 s so "in 12 min" stays right.
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);

  const data = useMemo(
    () =>
      buildBentoHome({
        courses: state.courses,
        timetable: state.timetable,
        lectures,
        materials,
        assessments,
        events,
        weakTopics,
        studyStats,
        weeklyGoalHours: state.preferences?.weeklyStudyHours,
        now,
      }),
    [state.courses, state.timetable, state.preferences?.weeklyStudyHours, lectures, materials, assessments, events, weakTopics, studyStats, now]
  );

  const ready = academic.hydrated && lecturesLoaded && plannerHydrated && progressLoaded;
  const firstName = state.studentName.trim().split(/\s+/)[0] ?? '';
  const dateLabel = now.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
      {!ready ? (
        <BentoHomeSkeleton />
      ) : (
        <BentoHomeView
          data={data}
          dateLabel={dateLabel}
          greeting={firstName ? `${greetingFor(now)}, ${firstName}` : greetingFor(now)}
          unread={feed.unread}
          bottomInset={FAB_CLEARANCE}
          header={
            <>
              <PlanMessageCard />
              <MissingInfoPrompts />
            </>
          }
          actions={{
            startClass: (courseId) => {
              const course = state.courses.find((c) => c.id === courseId);
              router.push({
                pathname: '/lecture-recording',
                params: course ? { courseId: course.id, courseCode: course.code, courseTitle: course.title } : {},
              } as any);
            },
            prepare: (slotId) => router.push({ pathname: '/upcoming-lecture', params: { slotId } } as any),
            joinOnline: (url) => openMeeting(url),
            openCourse: (id) => router.push({ pathname: '/course/[id]', params: { id } } as any),
            openStudyHistory: () => router.push('/study/history' as Href),
            openAssessment: (id) => router.push(`/assessment/${id}` as Href),
            openPlan: () => router.push('/(tabs)/plan' as Href),
            practise: (courseId, concept) => router.push({ pathname: '/study/session', params: { courseId, concept } } as any),
            openRecap: () => router.push('/daily-recap' as Href),
            ask: () => router.push('/ask' as Href),
            search: () => router.push('/search' as Href),
            notifications: () => router.push('/notifications' as Href),
            addTimetable: () => router.push('/onboarding/student-timetable' as Href),
            uploadNotes: () => router.push('/material/new' as Href),
            addDeadline: () => router.push('/assessment/edit' as Href),
            openStudy: () => router.push('/study' as Href),
            record: () => router.push('/lecture-recording' as Href),
          }}
        />
      )}
    </SafeAreaView>
  );
}

const useStyles = makeStyles((t) => ({
  container: { flex: 1, backgroundColor: t.colors.surface },
}));
