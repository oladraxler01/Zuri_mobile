import React, { useState } from 'react';
import { Layer, Statement, TextLink } from '@/components/layers';
import { ReportAnswer } from '@/components/report-answer';
import { BottomSheet, Button, Text } from '@/theme';

export interface Idea {
  title: string;
  summary: string;
  /** More about it, shown only when asked for. */
  more?: string[];
  /** Where the lecturer said it, when the recording can be played. */
  hear?: { label: string; playing: boolean; onPress: () => void };
}

export interface IdeaRunnerProps {
  ideas: Idea[];
  onLeave: () => void;
  onAsk: (idea: Idea) => void;
  /** After the last idea. */
  finish: { label: string; onPress: () => void };
  surface: 'notes' | 'summary';
  refId?: string;
  start?: number;
}

/**
 * Key ideas: each one takes the whole screen, in as few words as it has.
 * "Learn more" opens the detail without leaving it.
 */
export function IdeaRunner({ ideas, onLeave, onAsk, finish, surface, refId, start = 0 }: IdeaRunnerProps) {
  const [at, setAt] = useState(Math.min(Math.max(0, start), ideas.length - 1));
  const [more, setMore] = useState(false);
  const idea = ideas[at];
  const last = at === ideas.length - 1;

  return (
    <>
      <Layer
        tone="forest"
        focus
        leave="close"
        onLeave={onLeave}
        step={{ at: at + 1, of: ideas.length }}
        headerActions={at > 0 ? [{ icon: 'chevron-back', label: 'Idea before', onPress: () => setAt(at - 1) }] : undefined}
        footer={
          <>
            <Button label={last ? finish.label : 'Next idea'} onPress={last ? finish.onPress : () => setAt(at + 1)} block />
            {idea.hear && <TextLink center label={idea.hear.label} onPress={idea.hear.onPress} />}
          </>
        }
      >
        <Statement>{idea.title}</Statement>
        {!!idea.summary && (
          <Text variant="title-2" color="text-muted">
            {idea.summary}
          </Text>
        )}
        <TextLink label="Learn more" onPress={() => setMore(true)} />
      </Layer>

      <BottomSheet
        visible={more}
        onDismiss={() => setMore(false)}
        title={idea.title}
        primary={{ label: 'Got it', onPress: () => setMore(false) }}
        secondary={{
          label: 'Ask Zuri to explain it',
          onPress: () => {
            setMore(false);
            onAsk(idea);
          },
        }}
      >
        {idea.more?.length ? idea.more.map((line, i) => <Text key={i}>{line}</Text>) : <Text>{idea.summary || 'Ask Zuri to explain this one.'}</Text>}
        <ReportAnswer key={at} text={[idea.title, idea.summary].filter(Boolean).join(': ')} surface={surface} refId={refId} />
      </BottomSheet>
    </>
  );
}
