import React, { useState } from 'react';
import { Platform, Share } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import Constants from 'expo-constants';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { monitoringEnabled, sendTestError } from '@/services/monitoring';
import { Button, Text } from '@/theme';

const ANSWERS = [
  { q: 'Recording a lecture', a: 'Tap Record in the bar at the bottom, or at the side on a computer. Put your phone face up, near the lecturer. Tap Finish when class ends.' },
  { q: 'Files Zuri can read', a: 'PDFs with text you can select, and plain text files. Word, PowerPoint and photos can’t be read yet.' },
  { q: 'Using Zuri offline', a: 'Recordings, notes, quizzes and saved papers all work offline. Uploads wait, and carry on by themselves when you’re back online.' },
  { q: 'How Zuri knows what I know', a: 'From your recent quiz answers and flashcards on each topic. Newer answers count more. A topic you haven’t practised says so.' },
  { q: 'Where my data is', a: 'On this phone, and in your Zuri account when you’re signed in. You can download or delete it in Settings, Privacy.' },
  { q: 'Who sees what I share', a: 'Everyone in the course you share it with, including people who join later, or only the person you send it to. They see your name and username. To take something back, open it and tap Remove.' },
  { q: 'Reporting or blocking someone', a: 'Open what they shared, or their page in People. Zuri reviews every report. Blocking hides what they share and stops them adding you or sending you things.' },
];
const FIRST = 3;

export function Help() {
  const { answer } = useLocalSearchParams<{ answer?: string }>();
  const [all, setAll] = useState(false);
  const [testSent, setTestSent] = useState(false);
  const one = answer === undefined ? undefined : ANSWERS[Number(answer)];
  const version = Constants.expoConfig?.version ?? '1.0.0';
  const report = () =>
    Share.share({
      message: `Zuri problem report\n\nWhat happened:\n\nWhat I expected:\n\nApp version ${version} · ${Platform.OS} ${String(Platform.Version)}`,
    }).catch(() => {});

  if (one) {
    return (
      <Layer leave="back" leaveTo="/settings/help" title={one.q}>
        <Text>{one.a}</Text>
        <TextLink label="That didn’t help" onPress={report} />
      </Layer>
    );
  }
  return (
    <Layer leave="back" leaveTo="/settings/more" title="Help" footer={<Button variant="secondary" label="Report a problem" onPress={report} block />}>
      <Rows>
        {ANSWERS.slice(0, all ? undefined : FIRST).map((a, i) => (
          <Row key={a.q} icon="help-circle-outline" title={a.q} onPress={() => router.push({ pathname: '/settings/help', params: { answer: String(i) } } as unknown as Href)} />
        ))}
        {process.env.EXPO_PUBLIC_DIAGNOSTICS === '1' && (
          <Row
            icon="bug-outline"
            title={monitoringEnabled ? 'Crash reporting is on' : 'Crash reporting is off'}
            hint={testSent ? 'Test error sent' : monitoringEnabled ? 'Tap to send a test error' : 'This build has no Sentry key'}
            onPress={monitoringEnabled ? () => setTestSent(sendTestError()) : undefined}
          />
        )}
      </Rows>
      {!all && <TextLink label="More questions" onPress={() => setAll(true)} />}
    </Layer>
  );
}
