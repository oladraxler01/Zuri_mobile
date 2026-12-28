import React from 'react';
import { router, type Href } from 'expo-router';
import { PlanMessageCard } from '@/components/billing/plan-message-card';
import { StudentHome, StudentHomeSkeleton } from '@/components/home/student-home';
import { useAcademic } from '@/context/academic-context';
import { useFeed } from '@/context/feed-context';
import { useHomeData } from '@/hooks/use-home-data';
import { useFlag } from '@/services/feature-flags';
import { greetingFor } from '@/utils/home-bento';
import { openMeeting } from '@/utils/meeting-link';

const go = (href: string, params?: Record<string, string>) => router.push((params ? { pathname: href, params } : href) as Href);

export default function HomeScreen() {
  const { state } = useAcademic();
  const { unread } = useFeed();
  const classPacks = useFlag('class_packs');
  const { data, now, firstName, lectureCount, ready } = useHomeData();
  if (!ready) return <StudentHomeSkeleton />;

  return (
    <StudentHome
      data={data}
      greeting={firstName ? `${greetingFor(now)}, ${firstName}` : greetingFor(now)}
      unread={unread}
      firstTime={!lectureCount}
      notice={<PlanMessageCard />}
      actions={{
        record: () => go('/lecture-recording', { quick: '1' }),
        ask: () => go('/ask'),
        upload: () => go('/material/new'),
        practise: () => go('/study'),
        search: () => go('/search'),
        myClass: classPacks ? () => go('/class') : undefined,
        notifications: () => go('/notifications'),
        startClass: (courseId) => {
          const c = state.courses.find((x) => x.id === courseId);
          go('/lecture-recording', c ? { courseId: c.id, courseCode: c.code, courseTitle: c.title } : { quick: '1' });
        },
        openClass: (slotId) => go('/upcoming-lecture', { slotId }),
        joinOnline: openMeeting,
        addTimetable: () => go('/onboarding/student-timetable'),
        openDue: (id) => go(`/assessment/${id}`),
        openWeek: () => go('/week'),
      }}
    />
  );
}
