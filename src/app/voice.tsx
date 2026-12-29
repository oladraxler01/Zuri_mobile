import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import type { Href } from 'expo-router';
import { useAcademic } from '@/context/academic-context';
import { useConversations } from '@/context/conversations-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { usePlanner } from '@/context/planner-context';
import { useVoiceConversation } from '@/hooks/use-voice-conversation';
import { useFlag } from '@/services/feature-flags';
import { createVoiceAsk, isQuotaError, voiceQuotaMessage } from '@/services/voice/ask';
import {
  createRecognizer,
  createSpeaker,
  englishVoices,
  loadVoiceSettings,
  requestVoicePermission,
  sampleVoice,
  saveVoiceSettings,
  voiceAvailable,
  type VoiceOption,
  type VoiceSettings,
} from '@/services/voice/native';
import { VoiceView } from '@/components/voice/voice-view';
import { BottomSheet, Chip, Text, makeStyles } from '@/theme';

const SPEEDS = [
  { label: 'Slower', rate: 0.85 },
  { label: 'Normal', rate: 1 },
  { label: 'Faster', rate: 1.15 },
];

/**
 * Talk to Zuri: a hands-free spoken conversation (behind the voice_chat_v1 flag).
 * The turns are saved like typed ones, in the chat it was opened from (?conversationId) or a new one.
 */
export default function VoiceScreen() {
  const on = useFlag('voice_chat_v1');
  if (!on || !voiceAvailable())
    return (
      <Redirect
        href={
          {
            pathname: '/ask',
            params: { mode: 'everything' },
          } as unknown as Href
        }
      />
    );
  return <VoiceConversationScreen />;
}

function VoiceConversationScreen() {
  const styles = useStyles();
  const { state: academic } = useAcademic();
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const { assessments } = usePlanner();
  const convs = useConversations();

  const data = useRef({
    courses: academic.courses,
    timetable: academic.timetable,
    assessments,
    lectures,
    materials,
  });
  useEffect(() => {
    data.current = { courses: academic.courses, timetable: academic.timetable, assessments, lectures, materials };
  }, [academic.courses, academic.timetable, assessments, lectures, materials]);
  const { conversationId } = useLocalSearchParams<{ conversationId?: string }>();
  /** Opened from the chat: ending, or typing instead, goes back to that same chat. */
  const fromChat = !!conversationId && router.canGoBack();
  const convId = useRef<string | undefined>(conversationId || undefined);
  const serverSaved = useRef(false);

  const voice = useVoiceConversation(() => ({
    recognizer: createRecognizer(),
    speaker: createSpeaker(),
    quotaMessage: voiceQuotaMessage,
    isQuotaError,
    ask: createVoiceAsk({
      data: () => data.current,
      conversationId: () => convId.current,
      save: (question) => {
        convId.current ??= convs.newId();
        serverSaved.current = false;
        const id = convId.current;
        return {
          conversation: {
            client_id: id,
            user_text: question,
            scope: { mode: 'everything', input: 'voice' },
          },
          onSaved: (serverId) => {
            serverSaved.current = true;
            convs.noteServerId(id, serverId);
          },
        };
      },
    }),
  }));

  // Keep each finished turn in Ask history, like a typed one.
  const kept = useRef(0);
  useEffect(() => {
    const turns = voice.turns;
    // 'idle' too: ending while Zuri is still talking keeps that answer.
    if (voice.state !== 'listening' && voice.state !== 'error' && voice.state !== 'idle') return;
    const pairs: { role: 'user' | 'zuri'; text: string; synced?: boolean }[] = [];
    const synced = serverSaved.current || undefined;
    let i = kept.current;
    while (i < turns.length) {
      if (turns[i].role === 'user' && turns[i + 1]?.role === 'zuri') {
        pairs.push({ role: 'user', text: turns[i].content, synced }, { role: 'zuri', text: turns[i + 1].content, synced });
        i += 2;
      } else if (turns[i].role === 'user' && i + 1 >= turns.length) {
        break; // still waiting for its answer
      } else {
        i++; // cut off before Zuri answered
      }
    }
    kept.current = i;
    if (!pairs.length) return;
    if (convId.current && convs.get(convId.current)) convs.append(convId.current, pairs);
    else convId.current = convs.start({ mode: 'everything' }, pairs, convId.current);
  }, [voice.state, voice.turns, convs]);

  // First use: what this is and what's sent; then the microphone permission.
  const [settings, setSettings] = useState<VoiceSettings | null>(null);
  const [intro, setIntro] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const convo = voice.convo;

  const begin = async () => {
    if (await requestVoicePermission()) convo.start();
    else convo.fail('Zuri needs the microphone and speech recognition. Allow them in Settings, then try again.');
  };

  useEffect(() => {
    let live = true;
    loadVoiceSettings().then((s) => {
      if (!live) return;
      setSettings(s);
      if (s.introSeen) begin();
      else setIntro(true);
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openSettings = () => {
    setShowSettings(true);
    englishVoices().then((v) => setVoices(v.slice(0, 6)));
  };

  const typeInstead = () => {
    convo.stop();
    if (fromChat) return router.back();
    router.replace(
      (convId.current
        ? { pathname: '/ask', params: { conversationId: convId.current } }
        : {
            pathname: '/ask',
            params: { mode: 'everything' },
          }) as unknown as Href
    );
  };

  return (
    <>
      <VoiceView
        state={voice.state}
        heard={voice.heard}
        question={voice.question}
        answer={voice.answer}
        muted={voice.muted}
        message={voice.message}
        onTap={() => (voice.state === 'idle' || voice.state === 'error' ? begin() : convo.tap())}
        onEnd={() => {
          convo.stop();
          if (router.canGoBack()) router.back();
          else router.replace('/(tabs)' as Href);
        }}
        onMute={() => convo.setMuted(!voice.muted)}
        onType={typeInstead}
        onSettings={openSettings}
      />

      <BottomSheet
        visible={intro}
        dismissible={false}
        onDismiss={() => setIntro(false)}
        title="Talk to Zuri"
        primary={{
          label: 'Start talking',
          onPress: () => {
            setIntro(false);
            setSettings(saveVoiceSettings({ introSeen: true }));
            begin();
          },
        }}
        secondary={{
          label: 'Not now',
          variant: 'text',
          onPress: () => {
            setIntro(false);
            router.back();
          },
        }}
      >
        <View style={styles.sheetBody}>
          <Text variant="body">Talk to Zuri about your classes. Earphones work best.</Text>
          <Text variant="body" color="text-muted">
            Your phone turns your speech into words, and may use Google or Apple to do it. Zuri gets the words, not the sound.
          </Text>
        </View>
      </BottomSheet>

      <BottomSheet
        visible={showSettings}
        onDismiss={() => setShowSettings(false)}
        title="Zuri’s voice"
        primary={{ label: 'Done', onPress: () => setShowSettings(false) }}
      >
        <View style={styles.sheetBody}>
          <Text variant="subhead" color="text-muted">
            Speed
          </Text>
          <View style={styles.chips}>
            {SPEEDS.map((s) => (
              <Chip
                key={s.label}
                label={s.label}
                role="radio"
                selected={(settings?.rate ?? 1) === s.rate}
                onPress={() => {
                  setSettings(saveVoiceSettings({ rate: s.rate }));
                  sampleVoice(settings?.voice, s.rate);
                }}
              />
            ))}
          </View>
          {voices.length > 1 && (
            <>
              <Text variant="subhead" color="text-muted">
                Voice
              </Text>
              <View style={styles.chips}>
                {voices.map((v, i) => (
                  <Chip
                    key={v.id}
                    label={`${v.name.replace(/^com\.apple\.\S+\./, '')} (${v.language})`}
                    role="radio"
                    selected={settings?.voice ? settings.voice === v.id : i === 0}
                    onPress={() => {
                      setSettings(saveVoiceSettings({ voice: v.id }));
                      sampleVoice(v.id, settings?.rate ?? 1);
                    }}
                  />
                ))}
              </View>
            </>
          )}
        </View>
      </BottomSheet>
    </>
  );
}

const useStyles = makeStyles(({ space }) => ({
  sheetBody: { gap: space[3] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space[2] },
}));
