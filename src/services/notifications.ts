import { AppState, Platform } from "react-native";
import * as Notifications from "expo-notifications";
import type { CourseItem, TimetableSlot } from "@/context/academic-context";
import type { Assessment } from "@/types/planner";
import type { StudyBlock } from "@/utils/planner";
import type { PlannedNote } from "@/utils/companion";
import { parseTimeOfDay } from "@/utils/time";
import { meetingPlatform } from "@/utils/meeting-link";
import { registerThisDevice } from "@/services/notification-api";

/**
 * Local lecture reminders, scheduled on the phone from the timetable.
 * No server needed: each class gets a weekly repeating reminder
 * `leadMinutes` before it starts.
 */

export const notificationsSupported = Platform.OS !== "web";

/**
 * Android channels. Each has its own sound/vibration and its own switch in the
 * phone's settings. A channel's sound and importance can't change once created,
 * so new behaviour needs a new channel id.
 */
const CHANNEL_CLASS = "class-alerts";
const CHANNEL_STUDY = "study-time";
const CHANNEL_DEADLINE = "deadlines";
const CHANNEL_FRIENDLY = "from-zuri";
const OLD_CHANNELS = ["lectures"];

async function setUpChannels(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL_CLASS, {
    name: "Class alerts",
    description:
      "Before each class and when it starts. Loud, with a long vibration.",
    importance: Notifications.AndroidImportance.MAX,
    sound: "default",
    vibrationPattern: [0, 700, 300, 700, 300, 700],
    enableVibrate: true,
    enableLights: true,
    lightColor: "#E9C349",
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync(CHANNEL_STUDY, {
    name: "Study time",
    description: "Your daily reading time from your study plan.",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    vibrationPattern: [0, 300, 200, 300],
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  await Notifications.setNotificationChannelAsync(CHANNEL_DEADLINE, {
    name: "Deadlines, tests and exams",
    description: "The day before and a few hours before.",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
    vibrationPattern: [0, 400, 250, 400],
    enableVibrate: true,
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  // Ordinary importance: these can arrive in or near a class, so never loud.
  await Notifications.setNotificationChannelAsync(CHANNEL_FRIENDLY, {
    name: "From Zuri",
    description: "Class check-ins, your streak, questions and ideas for the day.",
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: "default",
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
  for (const id of OLD_CHANNELS)
    await Notifications.deleteNotificationChannelAsync(id).catch(() => {});
}
const SLOT_TO_WEEKDAY: Record<TimetableSlot["day"], number> = {
  // expo-notifications weekday: 1 = Sunday … 7 = Saturday
  Mon: 2,
  Tue: 3,
  Wed: 4,
  Thu: 5,
  Fri: 6,
  Sat: 7,
  Sun: 1,
};

export type NotificationPermission =
  | "granted"
  | "undetermined"
  | "denied"
  | "unsupported";

if (notificationsSupported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

let wasAllowed: boolean | null = null;
const allowedListeners = new Set<() => void>();
/** Runs when notifications go from off to on, here or in the phone's settings: reminders can be scheduled now. */
export function onNotificationsAllowed(fn: () => void): () => void {
  allowedListeners.add(fn);
  return () => {
    allowedListeners.delete(fn);
  };
}
function noteAllowed(allowed: boolean) {
  const turnedOn = allowed && wasAllowed === false;
  wasAllowed = allowed;
  if (!turnedOn) return;
  // Also let Zuri's server reach this phone (no-op when signed out).
  registerThisDevice();
  allowedListeners.forEach((fn) => fn());
}

export async function getNotificationPermission(): Promise<NotificationPermission> {
  if (!notificationsSupported) return "unsupported";
  try {
    const perm = await Notifications.getPermissionsAsync();
    noteAllowed(perm.granted);
    if (perm.granted) return "granted";
    return perm.canAskAgain ? "undetermined" : "denied";
  } catch {
    return "unsupported";
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!notificationsSupported) return "unsupported";
  try {
    const perm = await Notifications.requestPermissionsAsync();
    wasAllowed ??= false;
    noteAllowed(perm.granted);
    if (perm.granted) return "granted";
    return perm.canAskAgain ? "undetermined" : "denied";
  } catch {
    return "unsupported";
  }
}

/** The companion's own notifications; everything else belongs to syncLectureReminders. */
const COMPANION_ID = "zuri-";

async function cancelScheduled(match: (id: string) => boolean): Promise<void> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    all
      .filter((n) => match(n.identifier))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

/** Replace the companion's scheduled notifications with this plan (utils/companion.ts). */
export async function syncCompanionNotes(notes: PlannedNote[]): Promise<number> {
  if (!notificationsSupported) return 0;
  if ((await getNotificationPermission()) !== "granted") return 0;
  await cancelScheduled((id) => id.startsWith(COMPANION_ID));
  if (!notes.length) return 0;
  await setUpChannels();
  let count = 0;
  for (const n of notes) {
    if (n.at.getTime() <= Date.now()) continue;
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: n.id,
        content: { title: n.title, body: n.body, data: { href: n.href }, sound: "default" },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: n.at,
          channelId: CHANNEL_FRIENDLY,
        },
      });
      count++;
    } catch (e) {
      console.warn("Could not schedule", n.id, e);
    }
  }
  return count;
}

/**
 * Replace all scheduled reminders:
 * - one weekly reminder per timetable class (`leadMinutes` before)
 * - deadline reminders the day before and a few hours before each
 *   assignment/project (assignmentAlerts) and test/exam (examAlerts)
 */
export async function syncLectureReminders(opts: {
  enabled: boolean;
  leadMinutes: number;
  timetable: TimetableSlot[];
  courses: CourseItem[];
  assessments?: Assessment[];
  assignmentAlerts?: boolean;
  examAlerts?: boolean;
  /** Daily reading-time reminder (null: off). */
  study?: { hour: number; blocks: StudyBlock[] } | null;
}): Promise<number> {
  if (!notificationsSupported) return 0;
  if ((await getNotificationPermission()) !== "granted") return 0;

  await cancelScheduled((id) => !id.startsWith(COMPANION_ID));
  await setUpChannels();
  const deadlineCount =
    (await scheduleDeadlines(opts)) +
    (await scheduleStudyTime(opts.study ?? null));
  if (!opts.enabled || !opts.timetable.length) return deadlineCount;

  let count = 0;
  for (const slot of opts.timetable) {
    const course = opts.courses.find((c) => c.id === slot.courseId);
    const name =
      course?.title && course.title !== slot.courseCode
        ? `${slot.courseCode}: ${course.title}`
        : slot.courseCode;
    const online = !!slot.meetingUrl;
    const where = online ? " · online" : slot.venue ? ` · ${slot.venue}` : "";
    // Two alerts per class: `leadMinutes` before, and when it starts.
    const alerts = online
      ? [
          {
            id: `lecture-${slot.id}`,
            before: opts.leadMinutes,
            title: `⏰ ${slot.courseCode} starts in ${opts.leadMinutes} min (online)`,
            body: `${name}${where}. Tap to join on ${meetingPlatform(slot.meetingUrl!)}.`,
          },
          {
            id: `lecture-now-${slot.id}`,
            before: 0,
            title: `🎥 ${slot.courseCode} is starting now`,
            body: `${name}${where}. Tap to join the class.`,
          },
        ]
      : [
          {
            id: `lecture-${slot.id}`,
            before: opts.leadMinutes,
            title: `⏰ ${slot.courseCode} starts in ${opts.leadMinutes} min`,
            body: `${name}${where}. Get there, and tap to get ready to record.`,
          },
          {
            id: `lecture-now-${slot.id}`,
            before: 0,
            title: `🎙️ ${slot.courseCode} is starting now`,
            body: `${name}${where}. Tap to start recording, so you get notes afterwards.`,
          },
        ];
    for (const alert of alerts) {
      const w = weeklyAt(slot, alert.before);
      try {
        await Notifications.scheduleNotificationAsync({
          identifier: alert.id,
          content: {
            title: alert.title,
            body: alert.body,
            data: online
              ? { slotId: slot.id, meetingUrl: slot.meetingUrl }
              : { slotId: slot.id },
            sound: "default",
            priority: Notifications.AndroidNotificationPriority.MAX,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
            ...w,
            channelId: CHANNEL_CLASS,
          },
        });
        count++;
      } catch (e) {
        console.warn("Could not schedule reminder", alert.id, e);
      }
    }
  }
  return count + deadlineCount;
}

/** expo-notifications weekly trigger time for `minutesBefore` a class starts (wrapping to the day before). */
export function weeklyAt(
  slot: TimetableSlot,
  minutesBefore: number,
): { weekday: number; hour: number; minute: number } {
  const weekMinutes = 7 * 24 * 60;
  let at =
    (SLOT_TO_WEEKDAY[slot.day] - 1) * 24 * 60 +
    parseTimeOfDay(slot.startTime) -
    minutesBefore;
  at = ((at % weekMinutes) + weekMinutes) % weekMinutes;
  return {
    weekday: Math.floor(at / (24 * 60)) + 1,
    hour: Math.floor((at % (24 * 60)) / 60),
    minute: at % 60,
  };
}

/**
 * Reading time: one reminder a day for the next 7 days at the student's chosen hour,
 * saying what the study plan has for that day. Days with nothing planned get none.
 */
async function scheduleStudyTime(
  study: { hour: number; blocks: StudyBlock[] } | null,
): Promise<number> {
  if (!study) return 0;
  const now = Date.now();
  const byDay = new Map<string, StudyBlock[]>();
  for (const b of study.blocks)
    byDay.set(b.date, [...(byDay.get(b.date) ?? []), b]);
  let count = 0;
  for (const [date, blocks] of byDay) {
    const [y, m, d] = date.split("-").map(Number);
    const at = new Date(y, m - 1, d, study.hour, 0, 0);
    if (at.getTime() <= now) continue;
    const minutes = blocks.reduce((n, b) => n + b.minutes, 0);
    const first = blocks[0];
    const more = blocks.length > 1 ? ` + ${blocks.length - 1} more` : "";
    try {
      await Notifications.scheduleNotificationAsync({
        identifier: `study-${date}`,
        content: {
          title: `📚 Reading time: ${minutes} min today`,
          body: `${first.courseCode} ${first.kind}: ${first.title} (${first.minutes} min)${more}. Tap to start.`,
          data: { study: true },
          sound: "default",
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: at,
          channelId: CHANNEL_STUDY,
        },
      });
      count++;
    } catch (e) {
      console.warn("Could not schedule study reminder", date, e);
    }
  }
  return count;
}

async function scheduleDeadlines(opts: {
  assessments?: Assessment[];
  assignmentAlerts?: boolean;
  examAlerts?: boolean;
}): Promise<number> {
  const now = Date.now();
  let count = 0;
  for (const a of opts.assessments ?? []) {
    if (a.status === "done") continue;
    const timed = a.kind === "exam" || a.kind === "test";
    if (timed ? !opts.examAlerts : !opts.assignmentAlerts) continue;
    const due = new Date(a.dueAt).getTime();
    const label = timed ? "starts" : "is due";
    const reminders = [
      { at: due - 24 * 60 * 60 * 1000, when: "tomorrow" },
      {
        at: due - (timed ? 2 : 3) * 60 * 60 * 1000,
        when: `in ${timed ? 2 : 3} hours`,
      },
    ];
    for (const [i, r] of reminders.entries()) {
      if (r.at <= now) continue;
      try {
        await Notifications.scheduleNotificationAsync({
          identifier: `due-${a.id}-${i}`,
          content: {
            title: `${timed ? "📝" : "📌"} ${a.courseCode} ${a.kind} ${label} ${r.when}`,
            body: `${a.title}${a.venue ? ` · ${a.venue}` : ""}. Tap to see your checklist.`,
            data: { assessmentId: a.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: new Date(r.at),
            channelId: CHANNEL_DEADLINE,
          },
        });
        count++;
      } catch (e) {
        console.warn("Could not schedule deadline reminder", a.id, e);
      }
    }
  }
  return count;
}

/**
 * "Your CSC 201 notes are ready", shown straight away, only when Zuri isn't on screen
 * (on screen, the lecture page and Home already show it). Tapping opens the lecture (BUG-013).
 */
export async function notifyLectureReady(
  lecture: { id: string; courseCode: string },
  notesMade: boolean,
): Promise<void> {
  if (!notificationsSupported) return;
  try {
    if (AppState.currentState === "active") return;
    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;
    await Notifications.scheduleNotificationAsync({
      identifier: `lecture-ready-${lecture.id}`,
      content: {
        title: notesMade
          ? `Your ${lecture.courseCode} notes are ready`
          : `Your ${lecture.courseCode} transcript is saved`,
        body: notesMade
          ? "Summary, key points and practice questions are waiting. Tap to review."
          : "Notes couldn’t be made yet. Tap to read the transcript and try again.",
        data: { lectureId: lecture.id },
      },
      trigger: Platform.OS === "android" ? { channelId: CHANNEL_STUDY } : null,
    });
  } catch (e) {
    console.warn("Could not show the lecture-ready notification", e);
  }
}
