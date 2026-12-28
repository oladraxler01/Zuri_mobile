import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { kindMeta } from '@/components/planner/assessment-card';
import { dueHint } from '@/components/planner/day-rows';
import { ConfirmSheet } from '@/components/ui/confirm-sheet';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { usePlanner } from '@/context/planner-context';
import { useSendCopy } from '@/hooks/use-send-copy';
import { BottomSheet, Button, Text, TextField } from '@/theme';
import { buildStudyPlan, formatDue } from '@/utils/planner';
import { formatMinutes } from '@/utils/home-bento';

/** One deadline: when it is, what's left to do, and finishing it. */
export default function DeadlineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { state } = useAcademic();
  const planner = usePlanner();
  const sendCopy = useSendCopy();
  const { lectures } = useLectures();
  const a = planner.getAssessment(id);
  const [sheet, setSheet] = useSheet<'more' | 'step' | 'plan' | 'details' | 'delete'>();
  const [step, setStep] = useState('');
  const [finished, setFinished] = useState(false);
  const close = () => setSheet(null);
  const back = () => leaveLayer('/(tabs)/plan');

  if (!a) {
    return (
      <Layer focus leave="back" onLeave={back} footer={<Button label="Go back" onPress={back} block />}>
        <Statement>This was deleted</Statement>
      </Layer>
    );
  }

  const kind = kindMeta(a.kind).label.toLowerCase();
  const timed = a.kind === 'exam' || a.kind === 'test';
  const done = a.status === 'done';
  const plan = buildStudyPlan(planner.assessments, state.preferences.weeklyStudyHours, 14).filter((b) => b.assessmentId === a.id);
  const topics = timed
    ? [...new Map(lectures.filter((l) => l.courseId === a.courseId).flatMap((l) => l.analysis?.concepts ?? []).map((c) => [c.title.toLowerCase(), c.title])).values()]
    : [];

  const setDone = (value: boolean) =>
    planner.updateAssessment(a.id, { status: value ? 'done' : 'todo', steps: a.steps.map((s) => ({ ...s, done: value })) });
  const addStep = () => {
    const text = step.trim();
    if (!text) return;
    planner.updateAssessment(a.id, { steps: [...a.steps, { id: `s_${Date.now().toString(36)}`, text, done: false }], status: done ? 'in-progress' : a.status });
    setStep('');
    close();
  };
  const go = (href: unknown) => {
    close();
    router.push(href as Href);
  };

  if (finished) {
    return (
      <Layer tone="forest" focus footer={<Button label="Back to plan" onPress={back} block />}>
        <Mark icon="checkmark" />
        <Statement>{timed ? 'Done. Well done.' : 'Submitted. Well done.'}</Statement>
      </Layer>
    );
  }

  const { hint, hintTone } = dueHint(a);
  return (
    <>
      <Layer
        leave="back"
        leaveTo="/(tabs)/plan"
        label={a.courseCode}
        title={a.title}
        footer={
          <>
            <Button
              variant={done ? 'secondary' : 'primary'}
              label={done ? 'Not finished after all' : timed ? 'I’ve sat it' : 'I’ve submitted it'}
              onPress={() => {
                setDone(!done);
                if (!done) setFinished(true);
              }}
              block
            />
            <TextLink center label="More" onPress={() => setSheet('more')} />
          </>
        }
      >
        <View>
          <Text color={hintTone}>{hint}</Text>
          <Text variant="footnote" color="text-muted">
            {[formatDue(a.dueAt), a.venue].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Rows>
          {a.steps.map((s) => (
            <Row
              key={s.id}
              icon={s.done ? 'checkmark-circle' : 'ellipse-outline'}
              title={s.text}
              hint={s.done ? 'Done' : undefined}
              trailing={<View />}
              accessibilityLabel={`${s.text}, ${s.done ? 'done' : 'not done'}`}
              onPress={() => planner.toggleStep(a.id, s.id)}
            />
          ))}
        </Rows>
        <TextLink label="Add a step" onPress={() => setSheet('step')} />
      </Layer>

      <BottomSheet visible={sheet === 'step'} onDismiss={close} title="Add a step" primary={{ label: 'Add', onPress: addStep, disabled: !step.trim() }}>
        <TextField label="What needs doing?" value={step} onChangeText={setStep} onSubmitEditing={addStep} returnKeyType="done" />
      </BottomSheet>
      <BottomSheet visible={sheet === 'more'} onDismiss={close} title={`This ${kind}`}>
        <Rows>
          {plan.length > 0 && <Row icon="time-outline" title="Study plan" hint={`${plan.length} ${plan.length === 1 ? 'session' : 'sessions'}`} onPress={() => setSheet('plan')} />}
          {(!!a.notes || !!a.weight || topics.length > 0) && <Row icon="reader-outline" title={topics.length ? 'Details and topics' : 'Details'} onPress={() => setSheet('details')} />}
          <Row icon="sparkles-outline" title="Ask Zuri about it" onPress={() => go({ pathname: '/ask', params: { courseId: a.courseId, q: a.title } })} />
          <Row icon="document-text-outline" title={timed ? 'Past questions and notes' : 'Course materials'} onPress={() => go(`/course/${a.courseId}/materials`)} />
          {sendCopy && new Date(a.dueAt) > new Date() && (
            <Row
              icon="share-outline"
              title="Send it to classmates"
              onPress={() => {
                close();
                sendCopy.deadline(a.id, `${a.courseCode}: ${a.title}`);
              }}
            />
          )}
          <Row icon="create-outline" title="Edit" onPress={() => go({ pathname: '/assessment/edit', params: { id: a.id } })} />
          <Row icon="trash-outline" title="Delete" onPress={() => setSheet('delete')} />
        </Rows>
      </BottomSheet>
      <BottomSheet visible={sheet === 'plan'} onDismiss={close} title="Study plan" primary={{ label: 'OK', onPress: close }}>
        <Rows>
          {plan.map((b) => (
            <Row key={b.date} title={new Date(`${b.date}T00:00:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short' })} hint={formatMinutes(b.minutes)} />
          ))}
        </Rows>
      </BottomSheet>
      <BottomSheet visible={sheet === 'details'} onDismiss={close} title="Details" primary={{ label: 'OK', onPress: close }}>
        {!!a.weight && <Text>{`${a.weight}% of your grade`}</Text>}
        {!!a.notes && <Text>{a.notes}</Text>}
        {topics.length > 0 && (
          <Rows>
            <Text variant="headline">Topics from your classes</Text>
            {topics.map((t) => (
              <Row key={t} title={t} onPress={() => go({ pathname: '/study/session', params: { courseId: a.courseId, concept: t } })} />
            ))}
          </Rows>
        )}
      </BottomSheet>
      <ConfirmSheet
        visible={sheet === 'delete'}
        title={`Delete this ${kind}?`}
        message="Its checklist and reminders go too."
        confirmLabel="Delete"
        cancelLabel="Keep it"
        destructive
        onCancel={close}
        onConfirm={() => {
          close();
          back();
          planner.deleteAssessment(a.id);
        }}
      />
    </>
  );
}
