import { Redirect, type Href } from 'expo-router';

/** Chat history is a panel in the chat now (components/chat/chat-panel). Old links open it there. */
export default function AskHistoryScreen() {
  return <Redirect href={{ pathname: '/ask', params: { history: '1' } } as unknown as Href} />;
}
