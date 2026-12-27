import React, { useState } from 'react';
import { Layer, Mark, Statement } from '@/components/layers';
import { ReportAnswer } from '@/components/report-answer';
import { Button, Text } from '@/theme';

export interface StudyCard {
  question: string;
  answer: string;
}

/** One flashcard: the question fills the screen, then the answer does. */
export function CardFace({ card, shown, refId }: { card: StudyCard; shown: boolean; refId?: string }) {
  return shown ? (
    <>
      <Text variant="title-2" color="text-muted">
        {card.question}
      </Text>
      <Statement>{card.answer}</Statement>
      <ReportAnswer text={`${card.question}\n${card.answer}`} surface="flashcards" refId={refId} />
    </>
  ) : (
    <Statement>{card.question}</Statement>
  );
}

export function CardButtons({ shown, onShow, onRate }: { shown: boolean; onShow: () => void; onRate: (knew: boolean) => void }) {
  return shown ? (
    <>
      <Button label="I knew it" onPress={() => onRate(true)} block />
      <Button variant="secondary" label="Not yet" onPress={() => onRate(false)} block />
    </>
  ) : (
    <Button label="Show answer" onPress={onShow} block />
  );
}

/** Flashcards, one at a time, on the dark full-screen layer. */
export function CardRunner({ cards, refId, onLeave, onCard }: { cards: StudyCard[]; refId?: string; onLeave: () => void; onCard?: (card: StudyCard, knew: boolean) => void }) {
  const [at, setAt] = useState(0);
  const [shown, setShown] = useState(false);
  const [knew, setKnew] = useState(0);
  const done = at >= cards.length;

  if (done) {
    return (
      <Layer tone="forest" focus leave="close" onLeave={onLeave} footer={<Button label="Done" onPress={onLeave} block />}>
        <Mark icon="checkmark" />
        <Statement>{`${knew} of ${cards.length}`}</Statement>
        <Text variant="title-2" color="text-muted">
          {knew === cards.length ? 'You knew them all.' : 'The rest will come up again when you practise.'}
        </Text>
      </Layer>
    );
  }

  const card = cards[at];
  return (
    <Layer
      tone="forest"
      focus
      leave="close"
      onLeave={onLeave}
      step={{ at: at + 1, of: cards.length }}
      footer={
        <CardButtons
          shown={shown}
          onShow={() => setShown(true)}
          onRate={(ok) => {
            onCard?.(card, ok);
            if (ok) setKnew(knew + 1);
            setShown(false);
            setAt(at + 1);
          }}
        />
      }
    >
      <CardFace key={at} card={card} shown={shown} refId={refId} />
    </Layer>
  );
}
