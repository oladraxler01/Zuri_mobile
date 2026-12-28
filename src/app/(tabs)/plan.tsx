import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { MissingInfoPrompts } from '@/components/academic/missing-info';
import { Layer, Mark, Row, Rows, TextLink, TextTabs } from '@/components/layers';
import { DayRows, daySummary, dayTitle, DueRow, isFree, usePlanDays } from '@/components/planner/day-rows';
import { BottomSheet, Button, Text } from '@/theme';
import { groupDeadlines, localDateKey, type DeadlineGroup } from '@/utils/planner';

type Tab = 'today' | 'week' | 'due';

const GROUPS: { key: DeadlineGroup; label: string }[] = [
  { key: 'overdue', label: 'Overdue' },
  { key: 'this-week', label: 'This week' },
  { key: 'next-week', label: 'Next week' },
  { key: 'later', label: 'Later' },
];

const addNew = () => router.push('/assessment/edit' as Href);

/** Plan: one day at a time. The week, what's due and the month are each one tap away. */
export default function PlanScreen() {
  const [tab, setTab] = useState<Tab>('today');
  /** A day other than today, opened from the week. */
  const [picked, setPicked] = useState<string | null>(null);
  const [why, setWhy] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const plan = usePlanDays();
  const today = new Date();
  const week = plan.week(today);
  const day = week.find((d) => d.key === picked) ?? week[0];
  const groups = groupDeadlines(plan.assessments);
  const open = GROUPS.filter((g) => groups[g.key].length);
  const first = day.study[0];
  const nothingDue = tab === 'due' && !open.length;
  const free = tab === 'today' && isFree(day);

  const title = tab === 'today' ? dayTitle(day.date, today) : tab === 'week' ? 'This week' : 'Due';

  return (
    <>
      <Layer
        bottomEdge={false}
        title={title}
        actions={[{ icon: 'add', label: 'Add assignment or exam', onPress: addNew }]}
        footer={
          nothingDue ? (
            <Button label="Add a deadline" onPress={addNew} block />
          ) : free ? (
            <Button label="Practise for 10 minutes" onPress={() => router.push('/study' as Href)} block />
          ) : null
        }
      >
        <TextTabs<Tab>
          options={[
            { key: 'today', label: 'Today' },
            { key: 'week', label: 'Week' },
            { key: 'due', label: 'Due' },
          ]}
          value={tab}
          onChange={(k) => {
            setPicked(null);
            setTab(k);
          }}
        />

        {tab === 'today' &&
          (free ? (
            <>
              <Mark icon="calendar-outline" />
              <Text variant="title-2">Nothing planned</Text>
              <Text color="text-muted">Enjoy it, or get ahead.</Text>
            </>
          ) : (
            <>
              <DayRows day={day} courses={plan.courses} />
              {first && <TextLink label="Why this plan?" onPress={() => setWhy(true)} />}
            </>
          ))}

        {tab === 'week' && (
          <>
            <Rows>
              {week.map((d) => (
                <Row
                  key={d.key}
                  icon="calendar-outline"
                  title={dayTitle(d.date, today)}
                  hint={daySummary(d)}
                  onPress={() => {
                    setPicked(d.key === localDateKey(today) ? null : d.key);
                    setTab('today');
                  }}
                />
              ))}
            </Rows>
            <MissingInfoPrompts />
            <TextLink label="Edit timetable" onPress={() => router.push('/timetable' as Href)} />
            <TextLink label="See the month" onPress={() => router.push('/month' as Href)} />
          </>
        )}

        {tab === 'due' && (
          <>
            {nothingDue && <Text color="text-muted">Add assignments, tests and exams. Zuri plans your study around them and reminds you.</Text>}
            {open.map((g) => (
              <Rows key={g.key}>
                <Text variant="footnote" color={g.key === 'overdue' ? 'danger' : 'text-muted'} accessibilityRole="header">
                  {g.label}
                </Text>
                {groups[g.key].map((a) => (
                  <DueRow key={a.id} item={a} />
                ))}
              </Rows>
            ))}
            {groups.done.length > 0 && !showDone && <TextLink label={`Show ${groups.done.length} done`} onPress={() => setShowDone(true)} />}
            {showDone && (
              <Rows>
                {groups.done.map((a) => (
                  <DueRow key={a.id} item={a} />
                ))}
              </Rows>
            )}
          </>
        )}
      </Layer>

      <BottomSheet
        visible={why}
        onDismiss={() => setWhy(false)}
        title="Why this plan?"
        primary={{ label: 'OK', onPress: () => setWhy(false) }}
        secondary={{
          label: 'Change my weekly goal',
          variant: 'text',
          onPress: () => {
            setWhy(false);
            router.push('/settings/study' as Href);
          },
        }}
      >
        <Text>
          {`“${first?.title ?? 'Your next deadline'}” is due soonest, so it goes first. Zuri spreads the study over the days you have left and keeps the week near your ${plan.goal}-hour goal. Tick off steps and the plan shrinks.`}
        </Text>
      </BottomSheet>
    </>
  );
}
