import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BottomSheet, Button, Text, makeStyles, useTheme } from '@/theme';
import { useSession } from '@/context/session-context';
import { TUTORIAL_STEPS } from './steps';
import { closeTutorial, openIfDue, useTutorialOpen } from './tutorial-store';

/** The student tutorial is its own screen (app/tutorial): this opens it once, for a new account. */
export function TutorialWhenDue() {
  const { user } = useSession();
  const userId = user?.id;
  const open = useTutorialOpen();
  useEffect(() => {
    if (userId) openIfDue(userId);
  }, [userId]);
  useEffect(() => {
    if (!open) return;
    closeTutorial();
    router.push('/tutorial' as Href);
  }, [open]);
  return null;
}

/**
 * The lecturer tutorial: a few short steps, each with a button to the real screen. Opens by
 * itself the first time a new account reaches the app, and any time from Help.
 */
export function Tutorial({ role }: { role: 'lecturer' }) {
  const { user } = useSession();
  const userId = user?.id;
  const open = useTutorialOpen();

  useEffect(() => {
    if (userId) openIfDue(userId);
  }, [userId]);

  return open ? <TutorialSheet role={role} /> : null;
}

function TutorialSheet({ role }: { role: 'lecturer' }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  const [at, setAt] = useState(0);
  const steps = TUTORIAL_STEPS[role];
  const step = steps[at];
  const last = at === steps.length - 1;

  const go = () => {
    closeTutorial();
    router.push(step.href as Href);
  };

  return (
    <BottomSheet
      visible
      onDismiss={closeTutorial}
      title={step.title}
      primary={{ label: last ? 'Done' : 'Next', onPress: last ? closeTutorial : () => setAt(at + 1) }}
      secondary={{ label: step.action, onPress: go }}
    >
      <View style={styles.row}>
        <View style={styles.well}>
          <Ionicons name={step.icon} size={size['icon-md']} color={colors['on-tint']} />
        </View>
        <Text variant="callout" color="text-muted" style={styles.flex}>
          {step.body}
        </Text>
      </View>
      <View style={styles.foot}>
        <Text variant="footnote" color="text-subtle" style={styles.flex} accessibilityLiveRegion="polite">
          {`Step ${at + 1} of ${steps.length}`}
        </Text>
        {at > 0 ? <Button label="Back" size="sm" variant="text" onPress={() => setAt(at - 1)} /> : null}
        {!last ? <Button label="Skip" size="sm" variant="text" onPress={closeTutorial} /> : null}
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: t.space[4] },
  well: {
    width: t.size['touch-target'],
    height: t.size['touch-target'],
    borderRadius: t.radius.md,
    backgroundColor: t.colors.tint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foot: { flexDirection: 'row', alignItems: 'center', gap: t.space[2], minHeight: t.size['control-height-sm'] },
  flex: { flex: 1 },
}));
