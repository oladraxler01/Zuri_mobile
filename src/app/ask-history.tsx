import React, { useState } from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows, Statement, TextLink } from '@/components/layers';
import { useConversations } from '@/context/conversations-context';
import { BottomSheet, Button, Text, TextField } from '@/theme';
import { formatLectureDate } from '@/utils/time';

const PAGE = 12;

/** Past questions: the question and the day. Starring happens in the conversation itself. */
export default function AskHistoryScreen() {
  const { conversations, toggleSaved, remove } = useConversations();
  const [savedOnly, setSavedOnly] = useState(false);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [shown, setShown] = useState(PAGE);
  const [pickedId, setPickedId] = useState<string | null>(null);
  const picked = conversations.find((c) => c.id === pickedId);
  const ask = () => router.replace('/ask' as Href);

  if (!conversations.length) {
    return (
      <Layer focus leave="back" leaveTo="/ask" footer={<Button label="Ask something" onPress={ask} block />}>
        <Statement>Nothing here yet</Statement>
      </Layer>
    );
  }

  const q = query.trim().toLowerCase();
  const list = conversations
    .filter((c) => !savedOnly || c.saved)
    .filter((c) => !q || c.title.toLowerCase().includes(q) || c.messages.some((m) => m.text.toLowerCase().includes(q)));

  return (
    <>
      <Layer
        leave="back"
        leaveTo="/ask"
        title="Past questions"
        actions={[
          {
            icon: searching ? 'close' : 'search',
            label: searching ? 'Stop searching' : 'Search past questions',
            onPress: () => {
              setSearching(!searching);
              setQuery('');
            },
          },
        ]}
      >
        {searching && <TextField label="Search past questions" value={query} onChangeText={setQuery} autoFocus returnKeyType="search" />}
        {list.length ? (
          <Rows>
            {list.slice(0, shown).map((c) => (
              <Row
                key={c.id}
                icon={c.saved ? 'star' : 'chatbubble-outline'}
                title={c.title}
                hint={formatLectureDate(c.updatedAt)}
                onPress={() => router.push({ pathname: '/ask', params: { conversationId: c.id } } as unknown as Href)}
                trailing={<Button size="sm" variant="text" label="More" accessibilityLabel={`More for ${c.title}`} onPress={() => setPickedId(c.id)} />}
              />
            ))}
          </Rows>
        ) : (
          <Text color="text-muted">{q ? 'Nothing matches that.' : 'Star a conversation to keep it here.'}</Text>
        )}
        {list.length > shown && <TextLink label="Show older" onPress={() => setShown(shown + PAGE)} />}
        <TextLink label={savedOnly ? 'Show all' : 'Saved only'} onPress={() => setSavedOnly(!savedOnly)} />
      </Layer>
      <BottomSheet visible={!!picked} onDismiss={() => setPickedId(null)} title={picked?.title ?? ''}>
        <Rows>
          <Row
            icon={picked?.saved ? 'star' : 'star-outline'}
            title={picked?.saved ? 'Remove from saved' : 'Save it'}
            onPress={() => {
              toggleSaved(picked!.id);
              setPickedId(null);
            }}
          />
          <Row
            icon="trash-outline"
            title="Delete it"
            onPress={() => {
              const id = picked!.id;
              setPickedId(null);
              remove(id);
            }}
          />
        </Rows>
      </BottomSheet>
    </>
  );
}
