import React from 'react';
import { Platform } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { UniversityAccountPanel } from '@/components/account/university-panel';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { Help } from '@/components/settings/help';
import { Classmates, DeleteData, Privacy } from '@/components/settings/privacy';
import { AccountAlerts, CheckIns, OnTime, Reminders } from '@/components/settings/reminders';
import { PickSheet } from '@/components/ui/pick-sheet';
import { SwitchRow } from '@/components/ui/switch-row';
import { useAcademic } from '@/context/academic-context';
import { useSession } from '@/context/session-context';
import { useFlag } from '@/services/feature-flags';
import { Button, Text, useAppearance } from '@/theme';

/** One setting per layer: /settings/<name>. */
const SECTIONS: Record<string, React.ComponentType> = {
  account: Account,
  notifications: Reminders,
  'check-ins': CheckIns,
  alerts: AccountAlerts,
  'on-time': OnTime,
  recording: Recording,
  ai: Answers,
  privacy: Privacy,
  'delete-data': DeleteData,
  classmates: Classmates,
  study: Study,
  appearance: Appearance,
  university: University,
  help: Help,
};

export default function SettingsScreen() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const Section = SECTIONS[section];
  if (Section) return <Section />;
  return (
    <Layer leave="back" leaveTo="/settings" title="Nothing here" footer={<Button label="Go to Settings" onPress={() => router.replace('/settings' as Href)} block />}>
      <Text color="text-muted">This setting may have moved.</Text>
    </Layer>
  );
}

function Account() {
  const { state } = useAcademic();
  const { signOut, user } = useSession();
  return (
    <Layer
      leave="back"
      leaveTo="/settings"
      title="Account"
      footer={
        <>
          <Button
            variant="secondary"
            label="Sign out"
            onPress={() => {
              signOut();
              router.replace('/onboarding/welcome' as Href);
            }}
            block
          />
          {user && <TextLink center tone="danger" label="Delete account" onPress={() => router.push('/account/delete' as Href)} />}
        </>
      }
    >
      <Rows>
        <Row icon="person-outline" title={state.studentName || 'Add your name'} onPress={() => router.push('/profile/academic' as Href)} />
        <Row icon="mail-outline" title={user?.email || state.email || 'No email'} />
        {user && <Row icon="lock-closed-outline" title="Password" onPress={() => router.push('/account/password' as Href)} />}
        {user && <Row icon="phone-portrait-outline" title="Signed-in devices" onPress={() => router.push('/account/devices' as Href)} />}
      </Rows>
    </Layer>
  );
}

function Recording() {
  const backup = useFlag('recording');
  const { state, updatePreferences } = useAcademic();
  const p = state.preferences;
  const [sheet, setSheet] = useSheet<'quality'>();
  return (
    <>
      <Layer leave="back" leaveTo="/settings" title="Recording">
        <Rows>
          <Row icon="mic-outline" title="Sound quality" hint={p.recordingQuality === 'high' ? 'High' : 'Standard'} onPress={() => setSheet('quality')} />
          <SwitchRow
            icon="folder-outline"
            title="Keep audio on my phone"
            hint={p.keepAudio ? undefined : 'Deleted once notes are ready, so you can’t replay it'}
            value={p.keepAudio}
            onChange={(v) => updatePreferences({ keepAudio: v })}
          />
          {Platform.OS !== 'web' && (
            <SwitchRow
              icon="lock-closed-outline"
              title="Record with the phone locked"
              hint="No live text. Zuri writes out the recording once it has uploaded"
              value={!!p.recordLocked}
              onChange={(v) => updatePreferences({ recordLocked: v })}
            />
          )}
          {backup && (
            <SwitchRow
              icon="wifi-outline"
              title="Upload on Wi-Fi only"
              hint={p.uploadOnWifiOnly === false ? 'Can use about 115 MB of data an hour' : undefined}
              value={p.uploadOnWifiOnly !== false}
              onChange={(v) => updatePreferences({ uploadOnWifiOnly: v })}
            />
          )}
        </Rows>
      </Layer>
      <PickSheet
        visible={sheet === 'quality'}
        title="Sound quality"
        note="Standard is just as accurate for notes and takes about half the space."
        options={[{ key: 'standard', label: 'Standard' }, { key: 'high', label: 'High' }]}
        value={p.recordingQuality}
        onPick={(v) => updatePreferences({ recordingQuality: v as 'standard' | 'high' })}
        onDismiss={() => setSheet(null)}
      />
    </>
  );
}

function Answers() {
  const { state, updatePreferences } = useAcademic();
  const p = state.preferences;
  const [sheet, setSheet] = useSheet<'length'>();
  return (
    <>
      <Layer leave="back" leaveTo="/settings" title="How Zuri answers">
        <Rows>
          <Row icon="document-text-outline" title="Answer length" hint={p.aiAnswerStyle === 'detailed' ? 'Detailed' : 'Short first'} onPress={() => setSheet('length')} />
          <SwitchRow icon="sparkles-outline" title="Personal suggestions" hint="From your quiz answers and study history" value={p.aiPersonalise} onChange={(v) => updatePreferences({ aiPersonalise: v })} />
        </Rows>
      </Layer>
      <PickSheet
        visible={sheet === 'length'}
        title="How long should answers be?"
        options={[{ key: 'concise', label: 'Short first, more when I ask' }, { key: 'detailed', label: 'Detailed every time' }]}
        value={p.aiAnswerStyle}
        onPick={(v) => updatePreferences({ aiAnswerStyle: v as 'concise' | 'detailed' })}
        onDismiss={() => setSheet(null)}
      />
    </>
  );
}

const TIMES = [
  { key: 'morning', label: 'Morning' },
  { key: 'afternoon', label: 'Afternoon' },
  { key: 'evening', label: 'Evening' },
];
const SIZES = [5, 8, 12].map((n) => ({ key: n, label: `${n} questions` }));

function Study() {
  const { state, updatePreferences } = useAcademic();
  const p = state.preferences;
  const [sheet, setSheet] = useSheet<'time' | 'size'>();
  return (
    <>
      <Layer leave="back" leaveTo="/settings/more" title="Study preferences">
        <Rows>
          <Row icon="time-outline" title="Study time" hint={TIMES.find((t) => t.key === p.preferredStudyTime)?.label} onPress={() => setSheet('time')} />
          <Row icon="flash-outline" title="Practice length" hint={`${p.sessionSize} questions`} onPress={() => setSheet('size')} />
          <Row icon="calendar-outline" title="Weekly goal" hint={`${p.weeklyStudyHours} hours`} onPress={() => router.push('/profile/goals' as Href)} />
        </Rows>
      </Layer>
      <PickSheet
        visible={sheet === 'time'}
        title="When do you study best?"
        options={TIMES}
        value={p.preferredStudyTime as string}
        onPick={(v) => updatePreferences({ preferredStudyTime: v as 'morning' | 'afternoon' | 'evening' })}
        onDismiss={() => setSheet(null)}
      />
      <PickSheet visible={sheet === 'size'} title="Practice length" options={SIZES} value={p.sessionSize} onPick={(v) => updatePreferences({ sessionSize: v })} onDismiss={() => setSheet(null)} />
    </>
  );
}

function Appearance() {
  const { preference, setPreference } = useAppearance();
  return (
    <Layer leave="back" leaveTo="/settings/more" title="Light or dark">
      <Rows>
        {(
          [
            ['system', 'Same as my phone', 'phone-portrait-outline'],
            ['light', 'Light', 'sunny-outline'],
            ['dark', 'Dark', 'moon-outline'],
          ] as const
        ).map(([id, label, icon]) => (
          <Row
            key={id}
            icon={preference === id ? 'checkmark-circle' : icon}
            title={label}
            trailing={<></>}
            accessibilityLabel={preference === id ? `${label}, chosen` : label}
            onPress={() => setPreference(id)}
          />
        ))}
      </Rows>
    </Layer>
  );
}

function University() {
  return <UniversityAccountPanel />;
}
