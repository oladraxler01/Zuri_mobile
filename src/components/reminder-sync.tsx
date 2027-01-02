import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import type { Href } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { FEATURES } from '@/constants/features';
import { useSession } from '@/context/session-context';
import { useAcademic } from '@/context/academic-context';
import { usePlanner } from '@/context/planner-context';
import { useLectures } from '@/context/lectures-context';
import { useProgress } from '@/context/progress-context';
import { loadCompanion, markSchoolAsked, useCompanion } from '@/services/companion';
import { getNotificationPermission, notificationsSupported, onNotificationsAllowed, syncCompanionNotes, syncLectureReminders } from '@/services/notifications';
import { useFlag } from '@/services/feature-flags';
import { usePushReady } from '@/services/notification-api';
import { saveAcademicProfile } from '@/services/academic-api';
import { classesPaused, planCompanion } from '@/utils/companion';
import { buildStudyPlan, localDateKey } from '@/utils/planner';
import { openMeeting } from '@/utils/meeting-link';

/** Notifications about the school and parent apps. */
const LOCKED_NOTES = new Set(['school_review', 'school_role', 'guardian_linked', 'results_published', 'fee_payment']);

/**
 * Keeps lecture reminders in step with the timetable and preferences,
 * and opens the class when a reminder is tapped. Renders nothing.
 */
export function ReminderSync() {
  const { role } = useSession();
  const roleNow = useRef(role);
  useEffect(() => {
    roleNow.current = role;
  }, [role]);
  const { state, hydrated } = useAcademic();
  const { lectureReminders, reminderLeadMinutes, assignmentAlerts, examCountdown, weeklyStudyHours } = state.preferences;
  const studyReminders = state.preferences.studyReminders !== false;
  const studyHour = state.preferences.studyReminderHour ?? 19;
  const { assessments, hydrated: plannerReady } = usePlanner();
  // Phase 2: Zuri's server sends class reminders (at the profile's lead time, honouring
  // quiet hours, cancellations and moves). Then the phone mustn't schedule its own too,
  // unless the server can't reach it: then its own are the only ones.
  const serverReminders = useFlag('proactive_worker');
  const pushReady = usePushReady();
  const companion = useCompanion();
  const { lectures, loaded: lecturesReady } = useLectures();
  const { events, loaded: eventsReady } = useProgress();
  const level = state.preferences.companionLevel ?? 'full';
  const classChecks = state.preferences.classCheckIns !== false;

  // Coming back to the app is a visit: the plan starts again from now.
  const [visit, setVisit] = useState(0);
  useEffect(() => {
    loadCompanion();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      setVisit((n) => n + 1);
      getNotificationPermission(); // turned on in the phone's settings while away?
    });
    return () => sub.remove();
  }, []);

  // Nothing can be scheduled before the student allows it. The moment they do, schedule everything.
  const [allowed, setAllowed] = useState(0);
  useEffect(() => {
    getNotificationPermission();
    return onNotificationsAllowed(() => setAllowed((n) => n + 1));
  }, []);

  const planned = useRef('');
  useEffect(() => {
    if (!notificationsSupported || !hydrated || !companion || !lecturesReady || !eventsReady) return;
    const timer = setTimeout(() => {
      const notes = role === 'student'
        ? planCompanion({ now: new Date(), level, classChecks, state: companion, timetable: state.timetable, courses: state.courses, lectures, events })
        : [];
      const asks = notes.find((n) => n.id.startsWith('zuri-school-'));
      if (asks) markSchoolAsked(localDateKey(asks.at));
      const key = JSON.stringify(notes);
      if (planned.current === key) return;
      syncCompanionNotes(notes)
        // Nothing scheduled usually means no permission yet: try again next time.
        .then((n) => { planned.current = n || !notes.length ? key : ''; })
        .catch((e) => console.warn('Companion sync failed', e));
    }, 1500);
    return () => clearTimeout(timer);
  }, [visit, allowed, hydrated, companion, lecturesReady, eventsReady, role, level, classChecks, state.timetable, state.courses, lectures, events]);

  // On a break, strike or exams, weekly class reminders stop too.
  const onBreak = !!companion && classesPaused(companion, localDateKey(new Date()));

  // Keep the server's reminder lead time in step with the app setting (0 = no reminders,
  // also on a break: the server doesn't know about those).
  useEffect(() => {
    if (!serverReminders || !hydrated) return;
    saveAcademicProfile({ reminder_lead_minutes: lectureReminders && !onBreak ? reminderLeadMinutes : 0 }).catch(() => {});
  }, [serverReminders, hydrated, lectureReminders, reminderLeadMinutes, onBreak]);

  useEffect(() => {
    if (!hydrated || !plannerReady || !notificationsSupported) return;
    const student = role === 'student';
    // Wait for a pause so rapid edits (ticking steps) reschedule once.
    const timer = setTimeout(() => {
    syncLectureReminders({
      enabled: student && lectureReminders && !(serverReminders && pushReady) && !onBreak,
      leadMinutes: reminderLeadMinutes,
      timetable: state.timetable,
      courses: state.courses,
      assessments: student ? assessments : [],
      assignmentAlerts,
      examAlerts: examCountdown,
      study: student && studyReminders ? { hour: studyHour, blocks: buildStudyPlan(assessments, weeklyStudyHours, 7) } : null,
    }).catch((e) => console.warn('Reminder sync failed', e));
    }, 800);
    return () => clearTimeout(timer);
  }, [allowed, hydrated, plannerReady, role, lectureReminders, reminderLeadMinutes, assignmentAlerts, examCountdown, studyReminders, studyHour, weeklyStudyHours, state.timetable, state.courses, assessments, serverReminders, pushReady, onBreak]);

  useEffect(() => {
    if (!notificationsSupported) return;
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data ?? {};
      const toStudentResults = roleNow.current === 'student' && data.type === 'results_published';
      // Students only: these open the school, parent or Switch account screens. The app just opens.
      if (FEATURES.studentOnlyLaunch && LOCKED_NOTES.has(String(data.type)) && !toStudentResults) return;
      if (typeof data.href === 'string' && data.href.startsWith('/companion')) {
        router.push(data.href as Href);
      } else if (data.type === 'class_word' && typeof data.slot_id === 'string') {
        // Server push: classmates say the class is off or has moved.
        const date = typeof data.date === 'string' ? data.date : '';
        router.push({ pathname: '/companion/check-in', params: { serverSlotId: data.slot_id, date } } as unknown as Href);
      } else if (data.type === 'class_pack') {
        // Server push: a new file, or changed courses or class times.
        router.push((typeof data.pack_id === 'string' ? { pathname: '/class/[id]', params: { id: data.pack_id } } : '/class') as unknown as Href);
      } else if (data.type === 'daily_recap') {
        // Server push "Your day in class" (online classes).
        const date = typeof data.date === 'string' ? data.date : '';
        router.push({ pathname: '/daily-recap', params: date ? { date } : {} } as unknown as Href);
      } else if (typeof data.meetingUrl === 'string' && data.meetingUrl.startsWith('https://')) {
        // An online class: straight into the meeting.
        openMeeting(data.meetingUrl).then((ok) => {
          if (!ok && typeof data.slotId === 'string') {
            router.push({ pathname: '/upcoming-lecture', params: { slotId: data.slotId } } as unknown as Href);
          }
        });
      } else if (data.type === 'school_review') {
        router.push('/admin/reviews' as Href);
      } else if (data.type === 'school_role') {
        // They may be in the student or lecturer app: let them choose.
        router.push('/accounts' as Href);
      } else if (data.type === 'guardian_linked') {
        router.push('/profile/parents' as Href);
      } else if (data.type === 'results_published' || data.type === 'fee_payment') {
        // A parent reads their child's; a student their own.
        router.push((toStudentResults ? '/profile/results' : '/parent') as Href);
      } else if (data.action_type === 'open_plan') {
        // Server push: the free trial is about to end.
        router.push('/billing' as Href);
      } else if (data.study === true) {
        router.push('/study' as Href);
      } else if (typeof data.lectureId === 'string') {
        router.push(`/lecture/${data.lectureId}` as Href);
      } else if (typeof data.slotId === 'string') {
        router.push({ pathname: '/upcoming-lecture', params: { slotId: data.slotId } } as unknown as Href);
      } else if (typeof data.assessmentId === 'string') {
        router.push(`/assessment/${data.assessmentId}` as Href);
      } else if (FEATURES.classmates && (data.type === 'classmate_request' || data.type === 'classmate_share') && typeof data.request_id === 'string') {
        // Server push from "Ask classmates" (BACKEND_REQUESTS #25).
        router.push({ pathname: '/classmates/[id]', params: { id: data.request_id } } as unknown as Href);
      }
    });
    return () => sub.remove();
  }, []);

  return null;
}
