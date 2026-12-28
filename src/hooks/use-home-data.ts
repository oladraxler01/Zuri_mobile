import { useEffect, useMemo, useState } from 'react';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { useProgress } from '@/context/progress-context';
import { buildBentoHome } from '@/utils/home-bento';

/** What Home and "Your week" show, worked out from data already on the phone. */
export function useHomeData() {
  const { state, weakTopics, studyStats, hydrated } = useAcademic();
  const { lectures, loaded: lecturesLoaded } = useLectures();
  const { materials } = useMaterials();
  const { assessments, hydrated: plannerHydrated } = usePlanner();
  const { events, loaded: progressLoaded } = useProgress();

  // Every 30 s, so "in 12 min" stays right.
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
    [state.courses, state.timetable, state.preferences?.weeklyStudyHours, lectures, materials, assessments, events, weakTopics, studyStats, now],
  );
  return { data, now, lectureCount: lectures.length, firstName: state.studentName.trim().split(/\s+/)[0] ?? '', ready: hydrated && lecturesLoaded && plannerHydrated && progressLoaded };
}
