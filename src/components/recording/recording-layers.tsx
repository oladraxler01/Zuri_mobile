import React, { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Layer, Mark, OneNumber, Row, Rows, Statement, TextLink } from '@/components/layers';
import type { CourseItem } from '@/context/academic-context';
import { useSchoolWords } from '@/context/school-words-context';
import { BottomSheet, Button, makeStyles, Text, useTheme } from '@/theme';
import { Choices } from '@/components/ui/choices';
import { formatClock, formatDuration } from '@/utils/time';

/**
 * What recording looks like, one screen per moment. The microphone, the files and
 * saving are in app/lecture-recording; nothing here touches them.
 */

export function CourseSheet({ visible, courses, current, onPick, onClose }: { visible: boolean; courses: CourseItem[]; current?: string; onPick: (c: CourseItem | undefined) => void; onClose: () => void }) {
  const words = useSchoolWords();
  const pick = (c: CourseItem | undefined) => {
    onPick(c);
    onClose();
  };
  return (
    <BottomSheet visible={visible} onDismiss={onClose} title={`Which ${words.course}?`}>
      <Rows>
        {courses.map((c) => (
          <Row key={c.id} icon={c.id === current ? 'checkmark' : 'school-outline'} title={c.title || c.code} hint={c.code} onPress={() => pick(c)} />
        ))}
        <Row icon="time-outline" title="Choose later" onPress={() => pick(undefined)} />
      </Rows>
    </BottomSheet>
  );
}

export function ReadyToRecord({
  code,
  title,
  onStart,
  onClose,
  onCourse,
  live,
  onLive,
}: {
  code: string;
  title: string;
  onStart: () => void;
  onClose: () => void;
  onCourse?: () => void;
  live: boolean;
  /** Missing when this phone can't write live text, so there is nothing to choose. */
  onLive?: (on: boolean) => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const words = useSchoolWords();
  const [learn, setLearn] = useState(false);
  return (
    <>
      <Layer
        focus
        leave="close"
        onLeave={onClose}
        footer={
          <View style={styles.start}>
            <Pressable onPress={onStart} accessibilityRole="button" accessibilityLabel="Start recording" style={({ pressed }) => [styles.record, pressed && styles.pressed]}>
              <Ionicons name="mic" size={36} color={colors.accent} />
            </Pressable>
            <Text color="text-muted">Tap to start</Text>
            <TextLink center label="How recording works" onPress={() => setLearn(true)} />
          </View>
        }
      >
        <Statement>{code}</Statement>
        {title !== code && (
          <Text color="text-muted">
            {title}
          </Text>
        )}
        {onCourse && <TextLink label={`Change ${words.course}`} onPress={onCourse} />}
        {onLive && (
          <>
            <Choices
              label="While it records, I want to"
              options={[
                { key: 'live', label: 'See live text' },
                { key: 'locked', label: 'Lock my phone' },
              ]}
              value={live ? 'live' : 'locked'}
              onChange={(k) => onLive(k === 'live')}
            />
            <Text variant="footnote" color="text-muted">
              {live ? 'Keep Zuri open on your screen.' : 'You can lock it or use other apps. Zuri writes out the words after you finish.'}
            </Text>
          </>
        )}
      </Layer>
      <BottomSheet visible={learn} onDismiss={() => setLearn(false)} title="How recording works" primary={{ label: 'Got it', onPress: () => setLearn(false) }}>
        <Text>{`Put your phone face up, near the ${words.teacher}${live ? ', and keep Zuri open. It keeps the screen on while it records' : ''}.`}</Text>
        <Text>{live ? `Zuri writes down what it hears as the ${words.lecture} goes on. When you finish, it makes your notes from that.` : 'When you finish, Zuri writes out the recording and makes your notes.'}</Text>
        <Text>{`Let your ${words.teacher} know you’re recording.`}</Text>
      </BottomSheet>
    </>
  );
}

export function MicOff({ denied, onAllow, onClose }: { denied: boolean; onAllow: () => void; onClose: () => void }) {
  const words = useSchoolWords();
  return (
    <Layer
      focus
      leave="close"
      onLeave={onClose}
      footer={<Button label={denied ? 'Open phone settings' : 'Allow microphone'} onPress={denied ? () => Linking.openSettings() : onAllow} block />}
    >
      <Mark icon="mic-off-outline" tone={denied ? 'problem' : 'calm'} />
      <Statement>{denied ? 'Zuri can’t hear yet' : 'Let Zuri hear your classes'}</Statement>
      <Text color="text-muted">
        {denied ? 'Turn on the microphone for Zuri in your phone’s settings, then come back.' : 'It only listens after you tap Record.'}
      </Text>
      <Text color="text-muted">{`For live text, your phone’s own speech service (Google or Apple) may process the ${words.lecture} online.`}</Text>
    </Layer>
  );
}

export function RecordingFailed({ message, onRetry, onClose }: { message: string; onRetry: () => void; onClose: () => void }) {
  return (
    <Layer focus leave="close" onLeave={onClose} footer={<Button label="Try again" onPress={onRetry} block />}>
      <Mark icon="mic-off-outline" tone="problem" />
      <Statement>Recording stopped</Statement>
      <Text color="text-muted">
        {message}
      </Text>
    </Layer>
  );
}

export interface LiveText {
  text: string;
  interim: string;
  warning: string;
  missedSeconds: number;
}

interface RecordingNowProps {
  code: string;
  seconds: number;
  paused: boolean;
  /** A call or another app took the microphone: shown as paused until the student resumes. */
  interrupted?: boolean;
  /** The microphone only gives silence. */
  unheard?: boolean;
  /** Recording carries on with the phone locked. */
  background?: boolean;
  levels: number[];
  /** Missing when this device can't write live text. */
  live?: LiveText;
  onPause: () => void;
  onFinish: () => void;
  onCourse?: () => void;
}

/** Recording: the time, the sound, and two buttons. Live text is one layer down. */
export function RecordingNow({ code, seconds, paused, interrupted, unheard, background, levels, live, onPause, onFinish, onCourse }: RecordingNowProps) {
  const styles = useStyles();
  const words = useSchoolWords();
  const [reading, setReading] = useState(false);

  const status = interrupted
    ? 'A call or another app stopped the microphone'
    : paused
      ? 'Nothing is being recorded'
      : unheard
        ? 'Zuri can’t hear anything. A call or another app may be using the microphone'
      : live?.missedSeconds
        ? `Zuri missed ${formatDuration(live.missedSeconds)} while it was in the background`
        : background
          ? 'You can lock your phone'
          : 'Keep Zuri open while it records';

  if (reading && live) {
    return (
      <Layer
        tone="forest"
        leave="close"
        onLeave={() => setReading(false)}
        label={`Live text · ${formatClock(seconds)}`}
        footer={<Text color="text-muted">A rough guide. Your notes are made after you finish.</Text>}
      >
        <Text variant="title-2">
          {live.text || live.interim ? live.text : `Listening… words show here as the ${words.teacher} speaks.`}
          {live.interim ? <Text color="text-muted">{` ${live.interim}`}</Text> : null}
        </Text>
        {!!live.warning && <Text color="warning">{live.warning}</Text>}
      </Layer>
    );
  }

  return (
    <Layer
      tone="forest"
      focus
      footer={
        paused ? (
          <>
            <Button label="Resume" accessibilityLabel="Resume recording" onPress={onPause} block />
            <TextLink center label="Finish" onPress={onFinish} />
          </>
        ) : (
          <View style={styles.controls}>
            <Control label="Pause" accessibilityLabel="Pause recording" icon="pause" onPress={onPause} />
            <Control label="Finish" accessibilityLabel="Finish recording" icon="stop" main onPress={onFinish} />
          </View>
        )
      }
    >
      <Status paused={paused} label={`${paused ? 'Paused' : 'Recording'} · ${code}`} />
      <OneNumber value={formatClock(seconds)} label={status} />
      <Wave levels={levels} paused={paused} />
      {live ? <TextLink label="See live text" onPress={() => setReading(true)} /> : <Text color="text-muted">{background ? 'Zuri writes out the recording after you finish.' : 'Live text isn’t available here. Your audio is fine.'}</Text>}
      {onCourse && <TextLink tone="text-muted" label={`Change ${words.course}`} onPress={onCourse} />}
    </Layer>
  );
}

function Status({ paused, label }: { paused: boolean; label: string }) {
  const styles = useStyles();
  return (
    <View style={styles.now}>
      <View style={[styles.dot, paused && styles.dotPaused]} />
      <Text color="text-muted">{label}</Text>
    </View>
  );
}

function Wave({ levels, paused }: { levels: number[]; paused: boolean }) {
  const styles = useStyles();
  return (
    <View style={styles.wave} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {levels.map((l, i) => (
        <View key={i} style={[styles.bar, { height: 6 + l * 58, opacity: paused ? 0.3 : 0.35 + (i / levels.length) * 0.65 }]} />
      ))}
    </View>
  );
}

function Control({ label, icon, main, onPress, accessibilityLabel }: { label: string; icon: 'pause' | 'stop'; main?: boolean; onPress: () => void; accessibilityLabel: string }) {
  const styles = useStyles();
  const { colors, size } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [styles.control, pressed && styles.pressed]}>
      <View style={[styles.controlIcon, main && styles.controlMain]}>
        <Ionicons name={icon} size={size['icon-lg']} color={main ? colors['on-primary'] : colors.text} />
      </View>
      <Text variant="subhead">{label}</Text>
    </Pressable>
  );
}

export function Working({ title, note }: { title: string; note?: string }) {
  return (
    <Layer tone="forest" focus>
      <Mark icon="time-outline" />
      <Statement>{title}</Statement>
      {!!note && (
        <Text color="text-muted" accessibilityLiveRegion="polite">
          {note}
        </Text>
      )}
    </Layer>
  );
}

/** Only when saving failed: the recording is still here, and nothing goes without a choice. */
export function NotSavedYet({ message, onSave, onDelete }: { message: string; onSave: () => void; onDelete: () => void }) {
  return (
    <Layer
      focus
      footer={
        <>
          <Button label="Save it again" onPress={onSave} block />
          <TextLink center tone="danger" label="Delete recording" onPress={onDelete} />
        </>
      }
    >
      <Mark icon="alert" tone="problem" />
      <Statement>It isn’t saved yet</Statement>
      <Text color="text-muted">
        {message}
      </Text>
    </Layer>
  );
}

const useStyles = makeStyles((t) => ({
  start: { alignItems: 'center', gap: t.space[2] },
  record: { width: 96, height: 96, borderRadius: t.radius.full, backgroundColor: t.colors['surface-inverse'], alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
  now: { flexDirection: 'row', alignItems: 'center', gap: t.space[2] },
  dot: { width: 10, height: 10, borderRadius: t.radius.full, backgroundColor: t.colors.danger },
  dotPaused: { backgroundColor: t.colors['text-muted'] },
  wave: { flexDirection: 'row', alignItems: 'center', gap: t.space[1], height: 72, width: '100%', maxWidth: 420 },
  bar: { flex: 1, borderRadius: t.radius.full, backgroundColor: t.colors['accent-text'] },
  controls: { flexDirection: 'row', justifyContent: 'space-evenly', width: '100%', maxWidth: 420, alignSelf: 'center' },
  control: { alignItems: 'center', gap: t.space[2], minWidth: 96 },
  controlIcon: { width: 72, height: 72, borderRadius: t.radius.full, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: t.colors['border-strong'] },
  controlMain: { backgroundColor: t.colors.primary, borderColor: t.colors.primary },
}));
