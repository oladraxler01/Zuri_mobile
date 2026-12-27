import React, { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { getRecordingPermissionsAsync, requestRecordingPermissionsAsync } from 'expo-audio';
import { Layer, Mark, Statement, TextLink } from '@/components/layers';
import { BottomSheet, Button, Text } from '@/theme';
import { SETUP_STEPS } from '@/hooks/use-finish-setup';

/** The microphone, asked for at the end of set-up (?next= says where to go after). */
export default function MicrophonePermissionScreen() {
  const { next } = useLocalSearchParams<{ next?: string }>();
  const [state, setState] = useState<'checking' | 'ask' | 'denied'>('checking');
  const [learn, setLearn] = useState(false);
  const finish = () => router.replace((next || '/onboarding/complete') as Href);

  useEffect(() => {
    getRecordingPermissionsAsync()
      .then((p) => (p.granted ? finish() : setState(p.canAskAgain === false ? 'denied' : 'ask')))
      .catch(() => setState('ask'));
  }, []);

  const allow = async () => {
    try {
      const p = await requestRecordingPermissionsAsync();
      if (p.granted) return finish();
      setState(p.canAskAgain === false ? 'denied' : 'ask');
    } catch {
      setState('ask');
    }
  };

  if (state === 'checking') return <Layer />;
  const denied = state === 'denied';
  return (
    <>
      <Layer
        focus
        step={{ at: 5, of: SETUP_STEPS }}
        footer={
          <>
            <Button label={denied ? 'Open phone settings' : 'Allow microphone'} onPress={denied ? () => Linking.openSettings() : allow} block />
            <TextLink center label={denied ? 'Continue' : 'Not now'} onPress={finish} />
          </>
        }
      >
        <Mark icon="mic-outline" />
        <Statement>Let Zuri hear your lectures</Statement>
        <Text variant="title-2" color="text-muted">
          {denied ? 'The microphone is off for Zuri. Turn it on in your phone’s settings when you want to record.' : 'It only listens after you tap Record.'}
        </Text>
        <TextLink label="What happens to my recordings?" onPress={() => setLearn(true)} />
      </Layer>
      <BottomSheet visible={learn} onDismiss={() => setLearn(false)} title="Your recordings" primary={{ label: 'OK', onPress: () => setLearn(false) }}>
        <Text>They’re saved on your phone first. Zuri keeps a copy for 10 days on the free plan, longer on a paid plan. You can delete any recording at any time.</Text>
        <Text>For live text, your phone’s own speech service (Google or Apple) may process the audio online.</Text>
      </BottomSheet>
    </>
  );
}
