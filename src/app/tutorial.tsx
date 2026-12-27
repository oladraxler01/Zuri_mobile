import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Layer, leaveLayer, Mark, Statement, TextLink } from '@/components/layers';
import { SAMPLE, STUDENT_TUTORIAL } from '@/components/tutorial/sample';
import { Button, makeStyles, Text } from '@/theme';

const LISTEN_MS = 2500;

/** Learn Zuri by doing it once, on a sample. Opens after set-up, and any time from Settings. */
export default function TutorialScreen() {
  const [at, setAt] = useState(0);
  const [listening, setListening] = useState(false);
  const [asked, setAsked] = useState(false);
  const page = STUDENT_TUTORIAL[at];
  const last = at === STUDENT_TUTORIAL.length - 1;
  const leave = () => leaveLayer('/(tabs)');

  useEffect(() => {
    if (!listening) return;
    const t = setTimeout(() => {
      setListening(false);
      setAt(1);
    }, LISTEN_MS);
    return () => clearTimeout(t);
  }, [listening]);

  const next = () => {
    if (at === 0) return setListening(true);
    if (at === 2 && !asked) return setAsked(true);
    if (last) return router.replace('/onboarding/student-timetable' as Href);
    setAt(at + 1);
  };

  return (
    <Layer
      tone="forest"
      focus
      leave="close"
      onLeave={leave}
      step={{ at: at + 1, of: STUDENT_TUTORIAL.length }}
      footer={
        <>
          <Button label={at === 2 && asked ? 'Next' : page.action} loading={listening} onPress={next} block />
          <TextLink center tone="text-muted" label={last ? 'Go to Home' : 'Skip'} onPress={leave} />
        </>
      }
    >
      <Mark icon={page.icon} />
      <Statement>{listening ? 'Listening to a sample class…' : page.title}</Statement>
      <Text variant="title-2" color="text-muted">
        {listening ? SAMPLE.heard : page.body}
      </Text>
      {at === 1 && <Sample label="Key idea 1" text={SAMPLE.idea} />}
      {at === 2 && asked && <Sample label={SAMPLE.question} text={SAMPLE.answer} source={SAMPLE.source} />}
    </Layer>
  );
}

function Sample({ label, text, source }: { label: string; text: string; source?: string }) {
  const styles = useStyles();
  return (
    <View style={styles.sample} accessibilityLiveRegion="polite">
      <Text variant="footnote" color="text-muted">
        {label}
      </Text>
      <Text variant="title-2">{text}</Text>
      {!!source && <Text variant="footnote" color="text-muted">{source}</Text>}
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  sample: { borderLeftWidth: 3, borderLeftColor: t.colors['accent-text'], paddingLeft: t.space[4], gap: t.space[1] },
}));
