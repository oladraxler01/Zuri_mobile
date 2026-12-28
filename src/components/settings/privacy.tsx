import React, { useEffect, useState } from 'react';
import { Linking, Platform, Share } from 'react-native';
import { router, type Href } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { SwitchRow } from '@/components/ui/switch-row';
import { useClassmates } from '@/hooks/use-classmates';
import { PRIVACY_URL, TERMS_URL } from '@/constants/legal';
import { useAcademic } from '@/context/academic-context';
import { useConversations } from '@/context/conversations-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { useProgress } from '@/context/progress-context';
import { useResearch } from '@/context/research-context';
import { useSession } from '@/context/session-context';
import { getClassmateSettings, saveClassmateSettings, type ClassmateSettings } from '@/services/classmates-api';
import { useFlag } from '@/services/feature-flags';
import { BottomSheet, Button, Text } from '@/theme';
import { resetAllData } from '@/utils/reset';

export function Privacy() {
  const backup = useFlag('recording');
  const { state } = useAcademic();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const classmates = useClassmates();
  const { assessments } = usePlanner();
  const { events } = useProgress();
  const { conversations } = useConversations();
  const research = useResearch();
  const [sheet, setSheet] = useSheet<'stored' | 'legal'>();
  const [message, setMessage] = useState('');

  const download = async () => {
    const data = {
      exportedAt: new Date().toISOString(),
      app: 'Zuri',
      profile: { ...state },
      lectures: lectures.map(({ audioUri: _, ...l }) => l),
      materials: materials.map(({ uri: _, ...m }) => m),
      assessments,
      learningHistory: events,
      conversations,
      research: { projects: research.projects, papers: research.papers, saved: research.saved },
    };
    const json = JSON.stringify(data, null, 2);
    try {
      if (Platform.OS === 'web') {
        await Share.share({ message: json });
      } else {
        const file = new File(Paths.cache, 'zuri-data-export.json');
        await file.write(json);
        await Sharing.shareAsync(file.uri, { mimeType: 'application/json', dialogTitle: 'Your Zuri data' });
      }
      setMessage('Done. Recordings and files aren’t included.');
    } catch {
      setMessage('That didn’t work. Try again.');
    }
  };

  return (
    <>
      <Layer leave="back" leaveTo="/settings" title="Privacy">
        <Rows>
          <Row icon="document-text-outline" title="What Zuri stores" onPress={() => setSheet('stored')} />
          <Row icon="flash-outline" title="What Zuri remembers" onPress={() => router.push('/profile/knowledge' as Href)} />
          {classmates && <Row icon="people-outline" title="Classmates" onPress={() => router.push('/settings/classmates' as Href)} />}
          <Row icon="download-outline" title="Download my data" onPress={download} />
          <Row icon="trash-outline" title="Delete all my data" onPress={() => router.push('/settings/delete-data' as Href)} />
        </Rows>
        {!!message && (
          <Text variant="footnote" color="text-muted" accessibilityLiveRegion="polite">
            {message}
          </Text>
        )}
        <TextLink label="Policy and terms" onPress={() => setSheet('legal')} />
      </Layer>
      <BottomSheet visible={sheet === 'stored'} onDismiss={() => setSheet(null)} title="What Zuri stores" primary={{ label: 'OK', onPress: () => setSheet(null) }}>
        <Text>Your courses, lectures, notes, chats, research and progress.</Text>
        <Text color="text-muted">
          {backup
            ? 'It also keeps a copy of each recording: 10 days on the free plan, longer on a paid plan.'
            : 'Recordings and files stay on this phone until you choose to have them read.'}
        </Text>
      </BottomSheet>
      <BottomSheet visible={sheet === 'legal'} onDismiss={() => setSheet(null)} title="Policy and terms">
        <Rows>
          <Row icon="shield-checkmark-outline" title="Privacy policy" onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})} />
          <Row icon="document-text-outline" title="Terms" onPress={() => Linking.openURL(TERMS_URL).catch(() => {})} />
        </Rows>
      </BottomSheet>
    </>
  );
}

export function DeleteData() {
  const { signOut } = useSession();
  const [busy, setBusy] = useState(false);
  const leave = () => leaveLayer('/settings/privacy');
  const remove = async () => {
    setBusy(true);
    await resetAllData();
    signOut();
    router.replace('/onboarding/welcome' as Href);
  };
  return (
    <Layer
      focus
      leave="close"
      onLeave={leave}
      footer={
        <>
          <Button variant="danger" label="Delete everything" loading={busy} onPress={remove} block />
          <Button variant="secondary" label="Keep my data" disabled={busy} onPress={leave} block />
        </>
      }
    >
      <Mark icon="trash-outline" tone="problem" />
      <Statement>Delete everything on this phone?</Statement>
      <Text color="text-muted">Lectures, recordings, notes, chats and history go for good, and you’ll be signed out.</Text>
      <TextLink label="Delete my account too" onPress={() => router.push('/account/delete' as Href)} />
    </Layer>
  );
}

/** "Ask classmates" privacy (GET/PUT /classmates/settings). */
export function Classmates() {
  const { user } = useSession();
  const [s, setS] = useState<ClassmateSettings | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (user) getClassmateSettings().then(setS).catch(() => setError('That didn’t load.'));
  }, [user]);
  const set = (key: keyof ClassmateSettings, value: boolean) => {
    const before = s!;
    setS({ ...before, [key]: value });
    setError('');
    saveClassmateSettings({ [key]: value }).catch(() => {
      setS(before);
      setError('That didn’t save. Try again.');
    });
  };
  return (
    <Layer leave="back" leaveTo="/settings/privacy" title="Classmates">
      {!!error && <Text color="danger">{error}</Text>}
      {s && (
        <Rows>
          <SwitchRow title="Take part in Ask classmates" hint="They see your first name only" value={s.classmates_visible} onChange={(v) => set('classmates_visible', v)} />
          <SwitchRow title="Tell me about requests" hint="At most 3 a day" value={s.notify_classmate_requests} onChange={(v) => set('notify_classmate_requests', v)} />
        </Rows>
      )}
    </Layer>
  );
}
