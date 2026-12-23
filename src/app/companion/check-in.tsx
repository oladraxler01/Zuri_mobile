import React, { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { Button, Card, makeStyles, StateView, Text, TextField } from '@/theme';
import { CompanionScreen } from '@/components/companion-screen';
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
  const styles = useStyles();
  const params = useLocalSearchParams<{ slotId?: string; serverSlotId?: string; date?: string }>();
  const { state } = useAcademic();
  const { user } = useSession();
  const companion = useCompanion();
  const shared = useFlag('companion');
  const [venue, setVenue] = useState('');
  const [moving, setMoving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : localDateKey(new Date());
  const slot = state.timetable.find((s) => (params.slotId ? s.id === params.slotId : !!s.serverId && s.serverId === params.serverSlotId));

  if (!slot) {
    return (
      <CompanionScreen eyebrow="CLASS CHECK" title="Class not found">
        <StateView kind="empty" icon="calendar-outline" body="This class isn’t on your timetable any more." actionLabel="Open timetable" onAction={() => router.replace('/(tabs)/plan' as Href)} />
      </CompanionScreen>
    );
  }

  const said = companion?.answers[answerKey(slot.id, date)];
  const answer = async (status: ClassAnswer) => {
    if (busy) return;
    setMoving(false);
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

  return (
    <CompanionScreen eyebrow="CLASS CHECK" title={`Is ${slot.courseCode} holding?`} subtitle={`${slot.startTime} to ${slot.endTime}${slot.venue ? ` · ${slot.venue}` : ''}`}>
      {said ? (
        <Card title={SAID[said]} body={message || undefined}>
          <View style={styles.stack}>
            {said === 'holding' || said === 'moved' ? <Button label="Record this class" icon="mic-outline" onPress={record} /> : null}
            {said === 'not_there' ? <Button label="Add notes from class" icon="document-text-outline" onPress={() => router.replace('/material/new' as Href)} /> : null}
          </View>
        </Card>
      ) : null}
      <View style={styles.stack}>
        <Button block variant={said ? 'secondary' : 'primary'} icon="checkmark-circle-outline" label="It’s holding" disabled={busy} onPress={() => answer('holding')} />
        <Button block variant="secondary" icon="close-circle-outline" label="It’s cancelled" disabled={busy} onPress={() => answer('cancelled')} />
        <Button block variant="secondary" icon="location-outline" label="The venue changed" disabled={busy} onPress={() => setMoving(true)} />
        {moving ? (
          <View style={styles.stack}>
            <TextField label="New venue" value={venue} onChangeText={setVenue} autoFocus />
            <Button label="Save new venue" disabled={!venue.trim() || busy} onPress={() => answer('moved')} />
          </View>
        ) : null}
        <Button block variant="text" label="I’m not there" disabled={busy} onPress={() => answer('not_there')} />
        <Button block variant="text" label="School isn’t in session" onPress={() => router.push('/companion/school' as Href)} />
      </View>
      {shared && slot.serverId ? (
        <Text style={styles.note}>
          When two or more of you agree, Zuri tells the rest of the class. Classmates see how many people said it, never who. Your school sees totals only.
        </Text>
      ) : null}
    </CompanionScreen>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space[3] },
  note: { ...t.type.footnote, color: t.colors['text-muted'] },
}));
