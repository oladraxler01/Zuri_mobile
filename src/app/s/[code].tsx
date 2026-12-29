import React, { useCallback, useEffect, useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useAcademic } from '@/context/academic-context';
import { useNetwork } from '@/context/network-context';
import { usePlanner } from '@/context/planner-context';
import { useSession } from '@/context/session-context';
import { openCopy, planCopy, previewCopy, rememberCopyLink, reportCopy, whatsInCopy, type CopyContent, type CopyPlan, type CopyPreview } from '@/services/copy-link-api';
import { BottomSheet, Button, Text, TextField } from '@/theme';

/** A copy link (https://app.zurilearn.com/s/CODE): what a classmate set up, added in one tap. */
export default function CopyLinkScreen() {
  const { code: raw = '' } = useLocalSearchParams<{ code: string }>();
  const code = String(raw);
  const { user } = useSession();
  const { isOnline } = useNetwork();
  const { state, hydrated, addCourse, addTimetableSlot } = useAcademic();
  const { assessments, hydrated: planned, addAssessment } = usePlanner();
  const [preview, setPreview] = useState<CopyPreview | null>(null);
  const [copy, setCopy] = useState<CopyContent | null>(null);
  const [error, setError] = useState('');
  const [added, setAdded] = useState<CopyPlan['size'] | null>(null);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState('');
  const [reported, setReported] = useState('');
  const leave = () => leaveLayer('/');
  const signedIn = !!user;

  const load = useCallback(() => {
    if (!isOnline || !code) return;
    setError('');
    (signedIn ? openCopy(code).then(setCopy) : previewCopy(code).then(setPreview)).catch((e) => setError(e instanceof Error ? e.message : 'This link didn’t open.'));
  }, [isOnline, code, signedIn]);
  useEffect(load, [load]);

  const ready = signedIn ? copy && hydrated && planned : preview;
  if (!ready) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={error ? <Button label="Try again" onPress={load} block /> : undefined}>
        <Statement>{error ? 'That link didn’t open' : isOnline ? 'Opening…' : 'You’re offline'}</Statement>
        {(!!error || !isOnline) && <Text color="text-muted">{error || 'This link needs a connection.'}</Text>}
      </Layer>
    );
  }

  if (!signedIn || !copy) {
    const p = preview!;
    const signUp = async () => {
      await rememberCopyLink(code);
      router.push('/onboarding/welcome' as Href);
    };
    return (
      <Layer focus leave="close" onLeave={leave} footer={<Button label="Sign up to add it" onPress={signUp} block />}>
        <Statement>{p.title}</Statement>
        <Text>{whatsInCopy({ courses: p.courses.length, classes: p.courses.reduce((n, c) => n + c.classes, 0), deadlines: p.deadlines })}</Text>
        <Text color="text-muted">One tap adds it all once you’ve signed up.</Text>
      </Layer>
    );
  }

  if (added) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={<Button label="See your plan" onPress={() => router.replace('/(tabs)/plan' as Href)} block />}>
        <Mark icon="checkmark" />
        <Statement>Added</Statement>
        <Text color="text-muted">It’s your own copy, so change anything you like.</Text>
      </Layer>
    );
  }

  const plan = planCopy(copy, { courses: state.courses, timetable: state.timetable, assessments });
  const add = () => {
    for (const c of plan.courses) {
      const courseId = c.existingId ?? addCourse({ code: c.code, title: c.title, units: c.units, lecturer: c.lecturer });
      const courseCode = state.courses.find((x) => x.id === courseId)?.code ?? c.code;
      for (const s of c.classes) addTimetableSlot({ ...s, courseId, courseCode });
      for (const d of c.deadlines) addAssessment({ kind: d.kind, courseId, courseCode, title: d.title, dueAt: d.due_at, venue: d.venue ?? undefined, weight: d.weight ?? undefined });
    }
    setAdded(plan.size);
  };
  const sendReport = () => {
    setReporting(false);
    reportCopy(code, reason.trim())
      .then(() => setReported('Reported. Zuri will look at it.'))
      .catch(() => setReported('That report didn’t send. Try again.'));
  };
  const nothing = !plan.courses.length;
  return (
    <>
      <Layer
        leave="close"
        onLeave={leave}
        title={copy.title}
        footer={
          <>
            <Button label={nothing ? 'Go to Home' : 'Add to mine'} onPress={nothing ? leave : add} block />
            {!copy.mine && <TextLink center label="Report this" onPress={() => setReporting(true)} />}
          </>
        }
      >
        <Text color="text-muted">{nothing ? 'You already have all of this.' : 'Added to what you already have. Nothing of yours is replaced.'}</Text>
        <Rows>
          {plan.courses.map((c) => (
            <Row
              key={c.code}
              icon="school-outline"
              title={c.title === c.code ? c.code : `${c.code} · ${c.title}`}
              hint={whatsInCopy({ courses: 0, classes: c.classes.length, deadlines: c.deadlines.length }) || 'New course'}
            />
          ))}
        </Rows>
        {!!reported && <Text accessibilityLiveRegion="polite">{reported}</Text>}
      </Layer>
      <BottomSheet visible={reporting} onDismiss={() => setReporting(false)} title="Report this" primary={{ label: 'Send report', onPress: sendReport, disabled: !reason.trim() }}>
        <TextField label="What’s wrong with it?" value={reason} onChangeText={setReason} />
      </BottomSheet>
    </>
  );
}
