import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { router, type Href } from 'expo-router';
import { useLectures } from '@/context/lectures-context';
import { useSchoolWords } from '@/context/school-words-context';
import { askFirst } from '@/services/ask-first';
import { clearRecovered, interruptedRecording } from '@/services/recording/draft';
import { formatDuration } from '@/utils/time';

/** If the phone closed Zuri while it was recording, save what was recorded as soon as Zuri opens again. */
export function RecordingRecovery() {
  const { loaded, saveRecording } = useLectures();
  const words = useSchoolWords();
  const looked = useRef(false);
  useEffect(() => {
    if (!loaded || looked.current || Platform.OS === 'web') return;
    looked.current = true;
    (async () => {
      const found = await interruptedRecording();
      if (!found) return;
      if (found === 'lost') {
        await clearRecovered();
        askFirst('A recording was lost', `Zuri was closed while it recorded, and this phone kept nothing that can be played. Sorry about that.`);
        return;
      }
      const id = await saveRecording(found);
      await clearRecovered();
      askFirst('Your recording is safe', `Zuri was closed while it recorded ${found.courseCode}. It saved ${formatDuration(found.durationSeconds)}.`, [
        { text: 'OK', style: 'cancel' },
        { text: `Open the ${words.lecture}`, onPress: () => router.push(`/lecture/${id}` as Href) },
      ]);
    })().catch((e) => console.warn('[recording] could not recover', e)); // the draft stays for the next launch
  }, [loaded, saveRecording, words.lecture]);
  return null;
}
