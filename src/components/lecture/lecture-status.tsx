import React, { useState } from 'react';
import { Layer, leaveLayer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useSchoolWords } from '@/context/school-words-context';
import { isBackendConfigured } from '@/services/lecture-api';
import { BottomSheet, Button, Text } from '@/theme';
import type { Lecture } from '@/types/lecture';
import { capital, reword } from '@/utils/school-words';
import { formatDuration } from '@/utils/time';
import { lectureTitle } from './lecture-card';

const leave = () => leaveLayer('/lectures');

/** From saved to notes: what is happening, and that it's safe to leave. */
export function WorkingLayer({ lecture }: { lecture: Lecture }) {
  const words = useSchoolWords();
  const [open, setOpen] = useState(false);
  const uploading = lecture.status === 'uploading';
  const online = !!lecture.classSessionId;
  const percent = Math.round(Number(lecture.progress ?? 0) * 100);
  const spoken = lecture.liveTranscript?.reduce((n, s) => n + s.text.split(/\s+/).filter(Boolean).length, 0);

  const steps: { icon: 'checkmark-circle-outline' | 'time-outline' | 'ellipse-outline'; title: string; hint?: string }[] = [
    { icon: 'checkmark-circle-outline', title: online ? 'Class ended' : 'Saved on your phone', hint: online ? undefined : formatDuration(lecture.durationSeconds) },
    ...(lecture.liveTranscript
      ? [{ icon: 'checkmark-circle-outline' as const, title: 'Live text ready', hint: `${(spoken ?? 0).toLocaleString()} words` }]
      : []),
    ...(online
      ? []
      : [{ icon: uploading ? ('time-outline' as const) : ('checkmark-circle-outline' as const), title: uploading ? 'Sending it to Zuri' : 'Sent to Zuri', hint: uploading && !lecture.liveTranscript ? `${percent}%` : undefined }]),
    { icon: uploading ? 'ellipse-outline' : 'time-outline', title: 'Writing your notes and practice' },
  ];

  return (
    <>
      <Layer
        focus
        leave="close"
        onLeave={leave}
        label={lecture.courseCode}
        footer={
          <>
            <Button label="Done" onPress={leave} block />
            <TextLink center label="What’s happening?" onPress={() => setOpen(true)} />
          </>
        }
      >
        <Mark icon="document-text-outline" />
        <Statement>{online ? 'Making your class notes' : `Your ${words.lecture} is safe`}</Statement>
        <Text variant="title-2" color="text-muted">
          Zuri is making your notes. You can leave, they’ll be in {capital(words.lectures)} when they’re ready.
        </Text>
        {!isBackendConfigured && <Text color="text-muted">{`${capital(words.lecture)} notes are switched off in this build, so this one is only saved on your phone.`}</Text>}
      </Layer>
      <BottomSheet visible={open} onDismiss={() => setOpen(false)} title="Making your notes" primary={{ label: 'OK', onPress: () => setOpen(false) }}>
        <Rows>
          {steps.map((s) => (
            <Row key={s.title} {...s} />
          ))}
        </Rows>
      </BottomSheet>
    </>
  );
}

export function WaitingLayer({ lecture }: { lecture: Lecture }) {
  return (
    <Layer focus leave="close" onLeave={leave} label={lecture.courseCode} footer={<Button label="Done" onPress={leave} block />}>
      <Mark icon="cloud-offline-outline" />
      <Statement>Saved on your phone</Statement>
      <Text variant="title-2" color="text-muted">
        Your notes start by themselves when you’re back online.
      </Text>
    </Layer>
  );
}

export function FailedLayer({ lecture, onRetry, onDelete }: { lecture: Lecture; onRetry: () => void; onDelete: () => void }) {
  const words = useSchoolWords();
  return (
    <Layer
      focus
      leave="close"
      onLeave={leave}
      label={lecture.courseCode}
      footer={
        <>
          <Button label="Try again" onPress={onRetry} block />
          <TextLink center tone="danger" label="Delete recording" onPress={onDelete} />
        </>
      }
    >
      <Mark icon="alert" tone="problem" />
      <Statement>We couldn’t finish your notes</Statement>
      <Text variant="title-2" color="text-muted">
        Your recording is still saved on this phone.
      </Text>
      {!!lecture.error && <Text color="text-muted">{reword(lecture.error, words)}</Text>}
    </Layer>
  );
}

/** Shown once, when the notes are ready. */
export function ReadyLayer({ lecture, onIdeas, onOpen }: { lecture: Lecture; onIdeas: () => void; onOpen: () => void }) {
  const words = useSchoolWords();
  const ideas = lecture.analysis?.concepts.length ?? 0;
  return (
    <Layer
      tone="forest"
      focus
      leave="close"
      onLeave={onOpen}
      label={lecture.courseCode}
      footer={
        ideas ? (
          <>
            <Button label="Start with the key ideas" onPress={onIdeas} block />
            <TextLink center label={`Open the ${words.lecture}`} onPress={onOpen} />
          </>
        ) : (
          <Button label={`Open the ${words.lecture}`} onPress={onOpen} block />
        )
      }
    >
      <Mark icon="checkmark" />
      <Statement>{lectureTitle(lecture, words)}</Statement>
      <Text variant="title-2" color="text-muted">
        {ideas ? `Your notes are ready, with ${ideas} key ${ideas === 1 ? 'idea' : 'ideas'}.` : 'Your notes are ready.'}
      </Text>
    </Layer>
  );
}
