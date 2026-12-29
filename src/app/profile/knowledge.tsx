import React from 'react';
import { router, type Href } from 'expo-router';
import { Layer, Row, Rows, TextLink } from '@/components/layers';
import { useSheet } from '@/components/layers/use-sheet';
import { useConversations } from '@/context/conversations-context';
import { useLectures } from '@/context/lectures-context';
import { useMaterials } from '@/context/materials-context';
import { useProgress } from '@/context/progress-context';
import { BottomSheet, Text } from '@/theme';
import { removeKey } from '@/utils/storage';

type Memory = 'answers' | 'chats' | 'searches';
const CLEAR: Record<Memory, { title: string; body: string }> = {
  answers: { title: 'Clear my answers?', body: 'What you know, your history and your streak start again. Lectures and files stay.' },
  chats: { title: 'Delete your chat history?', body: 'Saved ones go too. Lectures and files stay.' },
  searches: { title: 'Clear recent searches?', body: 'They stop showing when you open search.' },
};
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** What Zuri remembers, and one way to clear each part. */
export default function RemembersScreen() {
  const { lectures } = useLectures();
  const { materials } = useMaterials();
  const progress = useProgress();
  const chats = useConversations();
  const [sheet, setSheet] = useSheet<'clear' | Memory>();
  const answers = progress.events.filter((e) => e.type === 'quiz-answer' || e.type === 'flashcard').length;
  const memory = sheet && sheet !== 'clear' ? sheet : null;

  const clear = () => {
    if (memory === 'answers') progress.clear();
    if (memory === 'chats') chats.conversations.forEach((c) => chats.remove(c.id));
    if (memory === 'searches') removeKey('lexi.recent-searches.v1');
    setSheet(null);
  };

  return (
    <>
      <Layer leave="back" leaveTo="/settings/privacy" title="What Zuri remembers">
        <Rows>
          <Row icon="mic-outline" title={count(lectures.length, 'lecture')} onPress={() => router.push('/lectures' as Href)} />
          <Row icon="document-text-outline" title={count(materials.length, 'file')} onPress={() => router.push('/materials' as Href)} />
          <Row icon="flash-outline" title={count(answers, 'answer')} onPress={() => router.push('/study/mastery' as Href)} />
          <Row icon="chatbubble-outline" title={count(chats.conversations.length, 'chat')} onPress={() => router.push({ pathname: '/ask', params: { history: '1' } } as unknown as Href)} />
        </Rows>
        <TextLink label="Clear something" onPress={() => setSheet('clear')} />
      </Layer>
      <BottomSheet visible={sheet === 'clear'} onDismiss={() => setSheet(null)} title="Clear what?">
        <Rows>
          <Row icon="flash-outline" title="My answers and streak" onPress={() => setSheet('answers')} />
          <Row icon="chatbubble-outline" title="Chat history" onPress={() => setSheet('chats')} />
          <Row icon="search-outline" title="Recent searches" onPress={() => setSheet('searches')} />
        </Rows>
      </BottomSheet>
      <BottomSheet
        visible={!!memory}
        onDismiss={() => setSheet(null)}
        title={memory ? CLEAR[memory].title : ''}
        primary={{ label: 'Clear', variant: 'danger', onPress: clear }}
        secondary={{ label: 'Keep', onPress: () => setSheet(null) }}
      >
        <Text>{memory ? CLEAR[memory].body : ''}</Text>
      </BottomSheet>
    </>
  );
}
