import React, { useState } from 'react';
import { Layer, leaveLayer, Row, Rows, Statement } from '@/components/layers';
import { BottomSheet, Button, Text } from '@/theme';
import { setSchoolStatus, useCompanion } from '@/services/companion';
import { classesPaused, type SchoolStatus } from '@/utils/companion';
import { localDateKey } from '@/utils/planner';

const REASONS: { key: Exclude<SchoolStatus, 'in_session'>; label: string }[] = [
  { key: 'break', label: 'We’re on a break' },
  { key: 'strike', label: 'There’s a strike' },
  { key: 'exams', label: 'It’s exam period' },
];
const LENGTHS = [7, 14, 28];

/** "Is school in session?" Pauses every class message until a day the student picks. */
export default function SchoolStatusScreen() {
  const companion = useCompanion();
  const [reason, setReason] = useState<Exclude<SchoolStatus, 'in_session'> | null>(null);
  const paused = !!companion && classesPaused(companion, localDateKey(new Date()));
  const done = () => leaveLayer('/(tabs)');

  const pause = (days: number) => {
    const until = new Date();
    until.setDate(until.getDate() + days);
    setSchoolStatus(reason!, localDateKey(until));
    done();
  };

  const until = companion?.schoolUntil;

  return (
    <>
      <Layer
        focus
        leave="close"
        onLeave={done}
        footer={
          <>
            <Button
              label="Yes, classes are on"
              onPress={() => {
                setSchoolStatus('in_session');
                done();
              }}
              block
            />
            {REASONS.map((r) => (
              <Button key={r.key} variant="secondary" label={r.label} onPress={() => setReason(r.key)} block />
            ))}
          </>
        }
      >
        <Statement>Is school in session?</Statement>
        <Text color="text-muted">
          {paused
            ? `Class messages are paused${until ? ` until ${new Date(`${until}T00:00:00`).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}` : ''}.`
            : 'Zuri stays quiet about classes when there aren’t any.'}
        </Text>
      </Layer>
      <BottomSheet visible={!!reason} onDismiss={() => setReason(null)} title="For about how long?">
        <Rows>
          {LENGTHS.map((d) => (
            <Row key={d} icon="time-outline" title={d === 7 ? '1 week' : `${d / 7} weeks`} onPress={() => pause(d)} />
          ))}
        </Rows>
      </BottomSheet>
    </>
  );
}
