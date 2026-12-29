import type { Conversation } from '@/context/conversations-context';
import { answerAsText, groupChats, repeatedChats } from '@/utils/chat-history';

const at = (y: number, m: number, d: number, h: number) => new Date(y, m, d, h).toISOString();
const c = (id: string, over: Partial<Conversation> = {}): Conversation => ({ id, title: 'Heaps', scope: {}, messages: [{ role: 'user', text: 'Heaps' }, { role: 'zuri', text: 'x' }], createdAt: '', updatedAt: at(2026, 11, 29, 9), saved: false, ...over });

it('groups by day, by the phone’s own midnight', () => {
  const now = new Date(2026, 11, 29, 10);
  const groups = groupChats([c('1'), c('2', { updatedAt: at(2026, 11, 28, 23) }), c('3', { updatedAt: at(2026, 11, 24, 1) }), c('4', { updatedAt: at(2026, 9, 1, 1) })], now);
  expect(groups.map((g) => [g.label, g.chats.map((x) => x.id).join()])).toEqual([['Today', '1'], ['Yesterday', '2'], ['Last 7 days', '3'], ['Older', '4']]);
});

it('only calls a chat repeated when nothing would be lost', () => {
  const long = c('long', { messages: [...c('x').messages, ...c('x').messages] });
  const list = [c('new'), c('old'), c('kept', { saved: true }), long, c('other', { scope: { courseId: 'c1' } })];
  expect(repeatedChats(list).map((x) => x.id)).toEqual(['old']);
});

it('copies an answer without the formatting marks', () => {
  expect(answerAsText('## Water\n- **H** in $\\text{H}_2\\text{O}$')).toBe('Water\n• H in H₂O');
});
