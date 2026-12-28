import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Mark, Row, Rows, Statement, TextLink } from '@/components/layers';
import { PersonSheet } from '@/components/sharing/person-sheet';
import { usePeople } from '@/hooks/use-people';
import { personLabel, removeContact, type ContactDTO } from '@/services/people-api';
import { Button, Text } from '@/theme';

const add = () => router.push('/people/add' as Href);

/** Just the people you study with. Adding and requests are their own layers. */
export default function PeopleScreen() {
  const p = usePeople();
  const [open, setOpen] = useState<ContactDTO | null>(null);
  const waiting = p.incoming.length + p.sent.length + p.blocked.length;
  const requests = waiting > 0 && (
    <TextLink
      label={p.incoming.length ? `${p.incoming.length} ${p.incoming.length === 1 ? 'request' : 'requests'} waiting` : 'Sent and blocked'}
      onPress={() => router.push('/people/requests' as Href)}
    />
  );

  if (p.failed) {
    return (
      <Layer focus leave="back" leaveTo="/you/others" footer={<Button label="Try again" onPress={p.load} block />}>
        <Mark icon="alert-outline" tone="problem" />
        <Statement>That didn’t load</Statement>
      </Layer>
    );
  }
  if (!p.signedIn || (!p.loading && !p.people.length)) {
    return (
      <Layer focus leave="back" leaveTo="/you/others" footer={p.signedIn ? <Button label="Add someone" onPress={add} block /> : undefined}>
        <Statement>{p.signedIn ? 'Study with someone' : 'Sign in first'}</Statement>
        <Text color="text-muted">Share notes and quizzes with classmates.</Text>
        {requests}
      </Layer>
    );
  }
  return (
    <>
      <Layer leave="back" leaveTo="/you/others" title="People" actions={[{ icon: 'add', label: 'Add someone', onPress: add }]} onRefresh={p.load}>
        {!p.isOnline && <Text color="text-muted">You’re offline. This is your last saved list.</Text>}
        {p.loading ? (
          <Text color="text-muted">Loading…</Text>
        ) : (
          <Rows>
            {p.people.map((c) => (
              <Row key={c.user_id} icon="person-outline" title={personLabel(c)} hint={c.username ? `@${c.username}` : undefined} onPress={p.isOnline ? () => setOpen(c) : undefined} />
            ))}
          </Rows>
        )}
        {requests}
      </Layer>
      <PersonSheet
        target={open && { person: open }}
        onClose={() => setOpen(null)}
        onChanged={p.load}
        extra={open ? { label: 'Remove from my people', onPress: () => p.act(open.user_id, () => removeContact(open.user_id)) } : undefined}
      />
    </>
  );
}
