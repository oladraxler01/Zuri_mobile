import React, { useEffect, useRef } from 'react';
import { router, useIsFocused, type Href } from 'expo-router';
import type { KeyboardAwareScrollViewRef } from 'react-native-keyboard-controller';
import { PlanMessageCard } from '@/components/billing/plan-message-card';
import { guideHome, readyGuide } from '@/components/guide/guide-store';
import { StudentHome, StudentHomeSkeleton } from '@/components/home/student-home';
import { useAcademic } from '@/context/academic-context';
import { useFeed } from '@/context/feed-context';
import { useSession } from '@/context/session-context';
import { useHistory } from '@/hooks/use-history';
import { useHomeOffer } from '@/hooks/use-offer-reminders';
import { useHomeData } from '@/hooks/use-home-data';
import { useFlag } from '@/services/feature-flags';
import { voiceAvailable } from '@/services/voice/native';
import { toggleShortcut, useHomeMemory } from '@/services/home-memory';
import { greetingFor } from '@/utils/home-bento';
import { openMeeting } from '@/utils/meeting-link';

const go = (href: string, params?: Record<string, string>) => router.push((params ? { pathname: href, params } : href) as Href);

export default function HomeScreen() {
  const { state } = useAcademic();
  const { unread } = useFeed();
  const bubbles = useFlag('class_packs');
  const voiceOn = useFlag('voice_chat_v1') && voiceAvailable();
  const { data, now, firstName, lectureCount, ready } = useHomeData();
  const { actions: picked } = useHomeMemory();
  const history = useHistory();
  useHomeOffer(ready, !!lectureCount || !!state.timetable.length || !!data.due.length);
  const { user } = useSession();
  const front = useIsFocused();
  const scroller = useRef<KeyboardAwareScrollViewRef>(null);
  const userId = user?.id;
  useEffect(() => {
    if (userId) readyGuide(userId);
  }, [userId]);
  useEffect(() => {
    if (!front || !ready) return;
    guideHome(() => scroller.current?.scrollToEnd({ animated: false }));
    return () => guideHome(null);
  }, [front, ready]);
  if (!ready) return <StudentHomeSkeleton />;

  // The course opened last; before any is opened, the one coming up, then the first.
  const lastCourse = history.find((h) => h.key.startsWith('course:'))?.key.slice('course:'.length) ?? data.nextClass?.courseId;
  const course = state.courses.find((c) => c.id === lastCourse) ?? state.courses[0];

  return (
    <StudentHome
      scroller={scroller}
      data={data}
      greeting={firstName ? `${greetingFor(now)}, ${firstName}` : greetingFor(now)}
      unread={unread}
      firstTime={!lectureCount}
      card={{
        picked,
        onPick: toggleShortcut,
        shortcuts: [
          { id: 'ask', icon: 'sparkles-outline', label: 'Ask', name: 'Ask Zuri', onPress: () => go('/ask') },
          { id: 'upload', icon: 'cloud-upload-outline', label: 'Upload', name: 'Upload a file', onPress: () => go('/material/new') },
          { id: 'practise', icon: 'flash-outline', label: 'Practise', name: 'Practise', onPress: () => go('/study') },
          ...(bubbles ? [{ id: 'bubbles' as const, icon: 'color-filter-outline' as const, label: 'Bubbles', name: 'Your bubbles', onPress: () => go('/class') }] : []),
          { id: 'timetable', icon: 'calendar-outline', label: 'Timetable', name: 'Your timetable', onPress: () => go('/timetable') },
          { id: 'course', icon: 'school-outline', label: course?.code ?? 'Courses', name: 'Your latest course', onPress: () => go(course ? `/course/${course.id}` : '/(tabs)/explore') },
          { id: 'research', icon: 'book-outline', label: 'Research', name: 'Research', onPress: () => go('/research') },
          { id: 'lectures', icon: 'mic-outline', label: 'Lectures', name: 'Your lectures', onPress: () => go('/lectures') },
          { id: 'files', icon: 'document-text-outline', label: 'Files', name: 'Your files', onPress: () => go('/materials') },
          { id: 'questions', icon: 'chatbubbles-outline', label: 'Chats', name: 'Chat history', onPress: () => go('/ask', { history: '1' }) },
          ...(voiceOn ? [{ id: 'talk' as const, icon: 'headset-outline' as const, label: 'Talk', name: 'Talk to Zuri, hands-free', onPress: () => go('/voice') }] : []),
          { id: 'deadline', icon: 'alarm-outline', label: 'Deadline', name: 'Add a deadline', onPress: () => go('/assessment/edit') },
          { id: 'progress', icon: 'stats-chart-outline', label: 'Progress', name: 'Your progress', onPress: () => go('/you/progress') },
          { id: 'history', icon: 'time-outline', label: 'History', name: 'What you opened last', onPress: () => go('/history') },
        ],
      }}
      notice={<PlanMessageCard />}
      actions={{
        record: () => go('/lecture-recording', { quick: '1' }),
        search: () => go('/search'),
        links: bubbles ? { open: (href) => go(href), make: () => go('/class') } : undefined,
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
