import React from 'react';
import { router, type Href } from 'expo-router';
import { Row, Rows } from '@/components/layers';
import { kindMeta } from '@/components/planner/assessment-card';
import { useAcademic, type TimetableSlot } from '@/context/academic-context';
import { usePlanner } from '@/context/planner-context';
import type { Assessment, CalendarEvent } from '@/types/planner';
import { buildStudyPlan, daysUntil, describeDue, localDateKey, startOfDay, type StudyBlock } from '@/utils/planner';
import { formatMinutes } from '@/utils/home-bento';
import { parseTimeOfDay, shortTime } from '@/utils/time';

const SLOT_DAY: TimetableSlot['day'][] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MS = 24 * 60 * 60 * 1000;

export interface PlanDay {
  key: string;
  date: Date;
  events: CalendarEvent[];
  due: Assessment[];
  classes: TimetableSlot[];
  study: StudyBlock[];
}

export function dayTitle(d: Date, today = new Date()): string {
  const diff = Math.round((startOfDay(d).getTime() - startOfDay(today).getTime()) / DAY_MS);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  return d.toLocaleDateString([], diff > 1 && diff < 7 ? { weekday: 'long' } : { weekday: 'long', day: 'numeric', month: 'short' });
}

/** Everything on one day: calendar dates, deadlines, classes and planned study. */
export function usePlanDays() {
  const { state } = useAcademic();
  const { assessments, calendar } = usePlanner();
  const goal = state.preferences.weeklyStudyHours;
  const plan = buildStudyPlan(assessments, goal, 7);

  const day = (date: Date): PlanDay => {
    const key = localDateKey(date);
    return {
      key,
      date,
      events: calendar.filter((e) => key >= e.date && key <= (e.endDate ?? e.date)),
      due: assessments.filter((a) => localDateKey(new Date(a.dueAt)) === key),
      classes: state.timetable
        .filter((s) => s.day === SLOT_DAY[date.getDay()])
        .sort((a, b) => parseTimeOfDay(a.startTime) - parseTimeOfDay(b.startTime)),
      study: plan.filter((b) => b.date === key),
    };
  };
  const week = (today: Date) => Array.from({ length: 7 }, (_, i) => day(new Date(startOfDay(today).getTime() + i * DAY_MS)));
  return { day, week, assessments, calendar, courses: state.courses, goal };
}

export const isFree = (d: PlanDay) => !d.events.length && !d.due.length && !d.classes.length && !d.study.length;

const count = (n: number, one: string, many = `${one}s`) => (n ? `${n} ${n === 1 ? one : many}` : '');

/** "2 classes, 1 due, 1h study" */
export function daySummary(d: PlanDay): string {
  const minutes = d.study.reduce((n, b) => n + b.minutes, 0);
  const open = d.due.filter((a) => a.status !== 'done').length;
  return [d.events[0]?.title, count(d.classes.length, 'class', 'classes'), open ? `${open} due` : '', minutes ? `${formatMinutes(minutes)} study` : ''].filter(Boolean).join(', ') || 'Free';
}

export function dueHint(a: Assessment): { hint: string; hintTone: 'text-muted' | 'danger' | 'warning' } {
  if (a.status === 'done') return { hint: 'Done', hintTone: 'text-muted' };
  const late = new Date(a.dueAt) < new Date();
  return { hint: describeDue(a), hintTone: late ? 'danger' : daysUntil(a.dueAt) <= 2 ? 'warning' : 'text-muted' };
}

export function DueRow({ item, onLeave }: { item: Assessment; onLeave?: () => void }) {
  const kind = kindMeta(item.kind);
  return (
    <Row
      icon={item.status === 'done' ? 'checkmark-circle-outline' : kind.icon}
      title={item.title}
      {...dueHint(item)}
      onPress={() => {
        onLeave?.();
        router.push(`/assessment/${item.id}` as Href);
      }}
    />
  );
}

/** `onLeave` runs before another screen opens, e.g. to close the sheet these rows are in. */
export function DayRows({ day, courses, onLeave }: { day: PlanDay; courses: { id: string; title: string }[]; onLeave?: () => void }) {
  const open = (href: unknown) => {
    onLeave?.();
    router.push(href as Href);
  };
  return (
    <Rows>
      {day.events.map((e) => (
        <Row key={e.id} icon="flag-outline" title={e.title} />
      ))}
      {day.due.map((a) => (
        <DueRow key={a.id} item={a} onLeave={onLeave} />
      ))}
      {day.classes.map((s) => (
        <Row
          key={s.id}
          icon="calendar-outline"
          title={courses.find((c) => c.id === s.courseId)?.title || s.courseCode}
          hint={[shortTime(s.startTime), s.venue].filter(Boolean).join(' · ')}
          onPress={() => open({ pathname: '/upcoming-lecture', params: { slotId: s.id } })}
        />
      ))}
      {day.study.map((b) => (
        <Row
          key={`study-${b.assessmentId}`}
          icon="book-outline"
          title={b.title}
          hint={`Study for ${formatMinutes(b.minutes)}`}
          onPress={() => open(`/assessment/${b.assessmentId}`)}
        />
      ))}
    </Rows>
  );
}
