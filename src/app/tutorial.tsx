import React, { useState } from 'react';
import { View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Statement, TextLink } from '@/components/layers';
import { Rise } from '@/components/tutorial/motion';
import { SCENES, type SceneKey } from '@/components/tutorial/sample';
import { AskScene, NotesScene, PractiseScene, RecordScene, RemindScene, TurnScene, type SceneProps } from '@/components/tutorial/scenes';
import { Button, makeStyles, Text } from '@/theme';

const STAGE: Record<SceneKey, React.ComponentType<SceneProps>> = {
  record: RecordScene,
  notes: NotesScene,
  ask: AskScene,
  practise: PractiseScene,
  remind: RemindScene,
  turn: TurnScene,
};

/**
 * Learn Zuri by using it, on a made-up class: record, read the notes, ask, practise, get reminded.
 * The student does each one; nothing moves on by itself. Opens by itself for a new account, and
 * from Settings at any time.
 */
export default function TutorialScreen() {
  const styles = useStyles();
  const [at, setAt] = useState(0);
  const [done, setDone] = useState(false);
  const scene = SCENES[at];
  const Stage = STAGE[scene.key];
  const last = at === SCENES.length - 1;
  const leave = () => leaveLayer('/(tabs)');

  const next = () => {
    setDone(false);
    setAt(at + 1);
  };
  // Stopping the recording is the way on: the notes are what comes out of it.
  const finish = () => (scene.key === 'record' ? next() : setDone(true));

  return (
    <Layer
      tone="forest"
      leave="close"
      onLeave={leave}
      step={{ at: at + 1, of: SCENES.length }}
      footer={
        last ? (
          <>
            <Button label="Record a lecture" onPress={() => router.replace({ pathname: '/lecture-recording', params: { quick: '1' } } as unknown as Href)} block />
            <TextLink center tone="text-muted" label="Go to Home" onPress={leave} />
          </>
        ) : (
          <View style={styles.foot}>{done ? <Button label="Next" onPress={next} block /> : <TextLink center tone="text-muted" label="Skip the tour" onPress={leave} />}</View>
        )
      }
    >
      <Rise key={scene.key} style={styles.words}>
        <Statement>{scene.title}</Statement>
        <View accessibilityLiveRegion="polite">
          <Text color="text-muted">{done && scene.after ? scene.after : scene.body}</Text>
        </View>
      </Rise>
      <Stage key={`${scene.key}-stage`} onDone={finish} />
    </Layer>
  );
}

const useStyles = makeStyles((t) => ({
  words: { gap: t.space[2] },
  foot: { minHeight: 52, justifyContent: 'center' },
}));
