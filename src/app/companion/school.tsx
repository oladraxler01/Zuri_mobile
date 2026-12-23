import React, { useState } from 'react';
import { View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Button, Card, makeStyles, Text } from '@/theme';
import { CompanionScreen } from '@/components/companion-screen';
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
  const styles = useStyles();
  const companion = useCompanion();
  const [reason, setReason] = useState<Exclude<SchoolStatus, 'in_session'> | null>(null);
  const paused = !!companion && classesPaused(companion, localDateKey(new Date()));
  const done = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)' as Href));

  const pause = (days: number) => {
    const until = new Date();
    until.setDate(until.getDate() + days);
    setSchoolStatus(reason!, localDateKey(until));
    done();
  };
  const until = companion?.schoolUntil?.split('-').map(Number);

  return (
    <CompanionScreen eyebrow="YOUR SCHOOL" title="Is school in session?" subtitle="Zuri stays quiet about classes when there aren’t any.">
      {paused ? (
        <Card
          title="Class messages are paused"
          body={until ? `Until ${new Date(until[0], until[1] - 1, until[2]).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' })}.` : undefined}
        />
      ) : null}
      <View style={styles.stack}>
        <Button block icon="checkmark-circle-outline" label="Yes, classes are on" onPress={() => { setSchoolStatus('in_session'); done(); }} />
        {REASONS.map((r) => (
          <Button key={r.key} block variant={reason === r.key ? 'tonal' : 'secondary'} label={r.label} onPress={() => setReason(r.key)} />
        ))}
      </View>
      {reason ? (
        <View style={styles.stack}>
          <Text style={styles.label}>For about how long?</Text>
          {LENGTHS.map((d) => (
            <Button key={d} block variant="secondary" label={d === 7 ? '1 week' : `${d / 7} weeks`} onPress={() => pause(d)} />
          ))}
        </View>
      ) : null}
    </CompanionScreen>
  );
}

const useStyles = makeStyles((t) => ({
  stack: { gap: t.space[3] },
  label: { ...t.type.headline, color: t.colors.text },
}));
