import React, { useState } from 'react';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { BottomSheet, Button, Text, TextField } from '@/theme';
import { shortTime } from '@/utils/time';
import { useAcademic } from '@/context/academic-context';
import { useSession } from '@/context/session-context';
import { sendCheckIn, setClassAnswer, useCompanion, type CheckInResult } from '@/services/companion';
import { useFlag } from '@/services/feature-flags';
import { answerKey, type ClassAnswer } from '@/utils/companion';
import { localDateKey } from '@/utils/planner';

const SAID: Record<ClassAnswer, string> = {
  holding: 'You said it’s holding.',
  cancelled: 'You said it’s cancelled.',
  moved: 'You said the venue changed.',
  not_there: 'You said you’re not there.',
};

const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);

/** What the class says, in counts. The student's own answer is one of them. */
export function classWord(c: CheckInResult['classmates'] | undefined): string {
  if (!c) return '';
  const parts = [
    c.holding ? `${people(c.holding)} said it’s holding` : '',
    c.cancelled ? `${people(c.cancelled)} said it’s cancelled` : '',
    c.moved ? `${people(c.moved)} said it moved${c.venue ? ` to ${c.venue}` : ''}` : '',
  ].filter(Boolean);
  return c.holding + c.cancelled + c.moved > 1 ? `So far, you included: ${parts.join(', ')}.` : '';
}

/** "Is CSC 301 holding?" One tap answers it. Opened from a notification. */
export default function CheckInScreen() {
  const params = useLocalSearchParams<{ slotId?: string; serverSlotId?: string; date?: string }>();
  const { state } = useAcademic();
  const { user } = useSession();
  const companion = useCompanion();
  const shared = useFlag('companion');
  const [venue, setVenue] = useState('');
  const [sheet, setSheet] = useSheet<'more' | 'moved' | 'who'>();
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : localDateKey(new Date());
  const slot = state.timetable.find((s) => (params.slotId ? s.id === params.slotId : !!s.serverId && s.serverId === params.serverSlotId));

  const leave = () => leaveLayer('/(tabs)');

  if (!slot) {
    return (
      <Layer focus leave="close" onLeave={leave} footer={<Button label="Open timetable" onPress={() => router.replace('/(tabs)/plan' as Href)} block />}>
        <Statement>This class isn’t on your timetable</Statement>
      </Layer>
    );
  }

  const said = companion?.answers[answerKey(slot.id, date)];
  const answer = async (status: ClassAnswer) => {
    if (busy) return;
    setChanging(false);
    setMessage('');
    setClassAnswer(slot.id, date, status);
    if (!user || !shared || !slot.serverId) return;
    setBusy(true);
    try {
      const res = await sendCheckIn({ slot_id: slot.serverId, date, status, ...(status === 'moved' ? { new_venue: venue.trim() } : {}) });
      setMessage(classWord(res.classmates));
    } catch {
      setMessage('Saved on this phone. Zuri couldn’t tell your classmates this time.');
    } finally {
      setBusy(false);
    }
  };
  const record = () =>
    router.replace({ pathname: '/lecture-recording', params: { courseId: slot.courseId, courseCode: slot.courseCode } } as unknown as Href);

  if (said && !changing) {
    const attending = said === 'holding' || said === 'moved';
    return (
      <Layer
        focus
        leave="close"
        onLeave={leave}
        footer={
          <>
            {attending && <Button label="Record this class" onPress={record} block />}
            {said === 'not_there' && <Button label="Add notes from class" onPress={() => router.replace('/material/new' as Href)} block />}
            <Button variant={said === 'cancelled' ? 'primary' : 'text'} label="Done" onPress={leave} block />
          </>
        }
      >
        <Mark icon="checkmark" />
        <Statement>Thanks, noted.</Statement>
        <Text color="text-muted">{[SAID[said], message].filter(Boolean).join(' ')}</Text>
        <TextLink label="Change my answer" onPress={() => setChanging(true)} />
      </Layer>
    );
  }

  return (
    <>
      <Layer
        focus
        leave="close"
        onLeave={leave}
        footer={
          <>
            <Button label="Yes, it’s holding" disabled={busy} onPress={() => answer('holding')} block />
            <Button variant="secondary" label="No, it’s cancelled" disabled={busy} onPress={() => answer('cancelled')} block />
            <TextLink center label="Something else" onPress={() => setSheet('more')} />
          </>
        }
      >
        <Statement>{`Is ${slot.courseCode} holding?`}</Statement>
        <Text color="text-muted">{[`${shortTime(slot.startTime)} to ${shortTime(slot.endTime)}`, slot.venue].filter(Boolean).join(' · ')}</Text>
        {shared && !!slot.serverId && <TextLink label="Who sees my answer?" onPress={() => setSheet('who')} />}
      </Layer>
      <BottomSheet visible={sheet === 'more'} onDismiss={() => setSheet(null)} title="What’s different?">
        <Rows>
          <Row icon="location-outline" title="The venue changed" onPress={() => setSheet('moved')} />
          <Row
            icon="person-outline"
            title="I’m not there"
            onPress={() => {
              setSheet(null);
              answer('not_there');
            }}
          />
          <Row
            icon="home-outline"
            title="School isn’t in session"
            onPress={() => {
              setSheet(null);
              router.push('/companion/school' as Href);
            }}
          />
        </Rows>
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'moved'}
        onDismiss={() => setSheet(null)}
        title="Where is it now?"
        primary={{
          label: 'Save',
          disabled: !venue.trim() || busy,
          onPress: () => {
            setSheet(null);
            answer('moved');
          },
        }}
      >
        <TextField label="New venue" value={venue} onChangeText={setVenue} />
      </BottomSheet>
      <BottomSheet visible={sheet === 'who'} onDismiss={() => setSheet(null)} title="Who sees my answer?" primary={{ label: 'OK', onPress: () => setSheet(null) }}>
        <Text>When two or more of you agree, Zuri tells the rest of the class. Classmates see how many people said it, never who. Your school sees totals only.</Text>
      </BottomSheet>
    </>
  );
}
