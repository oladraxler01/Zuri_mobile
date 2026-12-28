import React, { useEffect, useRef } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AudioPlayerBar } from '@/components/lecture/audio-player-bar';
import { TranscriptTab } from '@/components/lecture/transcript-tab';
import { withLecture } from '@/components/lecture/use-lecture';
import { LayerHeader, TitleRow } from '@/components/layers';
import { LAYER_WIDTH, useGrid } from '@/components/layers/use-grid';
import { useLectureAudio } from '@/hooks/use-lecture-audio';
import { makeStyles } from '@/theme';

/** What was said, following the recording as it plays. */
export default withLecture(function TranscriptScreen({ lecture }) {
  const styles = useStyles();
  const { margin } = useGrid();
  const { t } = useLocalSearchParams<{ t?: string }>();
  const audio = useLectureAudio(lecture);

  // Opened from a source under an answer: go to that moment once the recording is ready.
  const jumped = useRef(false);
  useEffect(() => {
    if (!audio.canPlay || jumped.current || !t) return;
    jumped.current = true;
    audio.seek(Number(t) || 0, false);
  }, [audio.canPlay, t]);

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.screen}>
      <LayerHeader leave="back" leaveTo={`/lecture/${lecture.id}`} label={lecture.courseCode} />
      <View style={[styles.title, { paddingHorizontal: margin, maxWidth: LAYER_WIDTH + margin * 2 }]}>
        <TitleRow title="Transcript" />
      </View>
      <TranscriptTab
        transcript={lecture.analysis.transcript}
        currentTime={audio.time}
        playing={audio.status.playing}
        canSeek={audio.canPlay}
        onSeek={(s) => audio.seek(s)}
      />
      {audio.canPlay && <AudioPlayerBar player={audio.player} status={audio.status} fallbackDuration={audio.part ? 0 : lecture.durationSeconds} part={audio.part} />}
    </SafeAreaView>
  );
});

const useStyles = makeStyles((t) => ({
  screen: { flex: 1, backgroundColor: t.colors.surface },
  title: { width: '100%', alignSelf: 'center' },
}));
