import React from 'react';
import { Layer, Row, Rows } from '@/components/layers';
import { usePeople } from '@/hooks/use-people';
import { askFirst } from '@/services/ask-first';
import { contactAction, personLabel, removeContact, type ContactDTO } from '@/services/people-api';
import { Text } from '@/theme';

/** People asking to connect, people you asked, and people you blocked. */
export default function RequestsScreen() {
  const p = usePeople();
  const id = (c: ContactDTO) => c.user_id;

  const answer = (c: ContactDTO) =>
    askFirst(`${personLabel(c)} wants to connect`, 'If you accept, you can send each other notes and files.', [
      { text: 'Accept', onPress: () => p.act(id(c), () => contactAction(id(c), 'accept')) },
      { text: 'Not now', onPress: () => p.act(id(c), () => contactAction(id(c), 'decline')) },
      { text: 'Block', style: 'destructive', onPress: () => p.act(id(c), () => contactAction(id(c), 'block')) },
    ]);
  const undo = (c: ContactDTO, title: string, yes: string) =>
    askFirst(title, undefined, [
      { text: 'Keep', style: 'cancel' },
      { text: yes, onPress: () => p.act(id(c), () => removeContact(id(c))) },
    ]);

  const nothing = !p.loading && !p.incoming.length && !p.sent.length && !p.blocked.length;
  return (
    <Layer leave="back" leaveTo="/people" title="Requests" onRefresh={p.load}>
      {!p.isOnline && <Text color="text-muted">You’re offline. Answers need a connection.</Text>}
      {nothing && <Text color="text-muted">No requests.</Text>}
      <Rows>
        {p.incoming.map((c) => (
          <Row key={id(c)} icon="person-add-outline" title={personLabel(c)} hint="Wants to connect" onPress={p.isOnline ? () => answer(c) : undefined} />
        ))}
        {p.sent.map((c) => (
          <Row key={id(c)} icon="time-outline" title={personLabel(c)} hint="You asked" onPress={p.isOnline ? () => undo(c, `Cancel your request to ${personLabel(c)}?`, 'Cancel request') : undefined} />
        ))}
        {p.blocked.map((c) => (
          <Row key={id(c)} icon="ban-outline" title={personLabel(c)} hint="Blocked" onPress={p.isOnline ? () => undo(c, `Unblock ${personLabel(c)}?`, 'Unblock') : undefined} />
        ))}
      </Rows>
    </Layer>
  );
}
