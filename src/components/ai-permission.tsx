import React, { useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import type { Href } from 'expo-router';
import { PRIVACY_URL } from '@/constants/legal';
import { isLockedRole } from '@/services/account-role';
import { useSession } from '@/context/session-context';
import { Button, Text, makeStyles } from '@/theme';
import { loadJSON, saveJSON, STORAGE_KEYS } from '@/utils/storage';
import { useSchoolWords } from '@/context/school-words-context';

type Allowed = Record<string, string>;

/**
 * Asks once per account, before anything is sent to an AI company: what is
 * shared, with whom, and whether that is OK. Apple requires this (App Review
 * Guideline 5.1.2(i)). Covers the whole app until the person decides, because
 * timetable import, the first step of setup, already uses AI.
 */
export function AIPermission() {
  const styles = useStyles();
  const router = useRouter();
  const { user, role, hydrated, signOut } = useSession();
  // The account the saved answer was read for, so switching accounts asks again.
  const words = useSchoolWords();
  const [checked, setChecked] = useState<{ id: string; allowed: boolean } | null>(null);
  const id = user?.id;

  useEffect(() => {
    if (!hydrated || !id) return;
    let current = true;
    loadJSON<Allowed>(STORAGE_KEYS.aiPermission).then((all) => {
      if (current) setChecked({ id, allowed: !!all?.[id] });
    });
    return () => {
      current = false;
    };
  }, [hydrated, id]);

  // The parent app sends nothing to AI, nor does the locked page. Opening another app asks then.
  if (!id || role === 'parent' || isLockedRole(role) || checked?.id !== id || checked.allowed) return null;

  const allow = async () => {
    setChecked({ id, allowed: true });
    const all = (await loadJSON<Allowed>(STORAGE_KEYS.aiPermission)) ?? {};
    saveJSON(STORAGE_KEYS.aiPermission, { ...all, [id]: new Date().toISOString() });
  };

  const decline = () => {
    signOut();
    router.replace('/onboarding/welcome' as Href);
  };

  return (
    <View style={styles.cover} accessibilityViewIsModal>
      <SafeAreaView style={styles.safe}>
        <ScrollView contentContainerStyle={styles.content}>
          <Text variant="title-1" accessibilityRole="header">
            Can Zuri use AI with your study material?
          </Text>
          <Text>
            Zuri works by sending what you give it to AI companies, which write your notes, answers and quizzes.
          </Text>
          <View style={styles.group}>
            <Text variant="headline">What is sent</Text>
            <Text>
              Your questions and chats, {words.lecture} recordings and transcripts, notes, and the files and photos you upload,
              including your timetable.
            </Text>
          </View>
          <View style={styles.group}>
            <Text variant="headline">Who gets it</Text>
            <Text>
              OpenRouter, and the AI companies it passes requests to, such as Google, OpenAI and Anthropic. While you
              record, your phone’s speech service (Apple or Google) may also process the audio.
            </Text>
          </View>
          <Text>
            <Text
              color="accent-text"
              accessibilityRole="link"
              onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})}
            >
              Read the Privacy Policy
            </Text>
          </Text>
        </ScrollView>
        <View style={styles.actions}>
          <Button label="Allow and continue" onPress={allow} block />
          <Button label="Don’t allow, sign out" variant="text" onPress={decline} block />
        </View>
      </SafeAreaView>
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  cover: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: t.colors.surface },
  safe: { flex: 1 },
  content: { padding: 24, gap: 20 },
  group: { gap: 6 },
  actions: { paddingHorizontal: 24, paddingBottom: 12, gap: 4 },
}));
