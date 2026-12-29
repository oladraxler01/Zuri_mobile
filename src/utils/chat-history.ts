import type { Conversation } from '@/context/conversations-context';
import { latexToText } from '@/utils/latex-to-text';

export interface ChatGroup {
  label: string;
  chats: Conversation[];
}

/** Chats under Today, Yesterday, Last 7 days and Older. Newest first, as given. */
export function groupChats(chats: Conversation[], now = new Date()): ChatGroup[] {
  const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const day = 24 * 60 * 60 * 1000;
  const groups: ChatGroup[] = ['Today', 'Yesterday', 'Last 7 days', 'Older'].map((label) => ({ label, chats: [] }));
  for (const c of chats) {
    const at = new Date(c.updatedAt).getTime();
    groups[at >= midnight ? 0 : at >= midnight - day ? 1 : at >= midnight - 7 * day ? 2 : 3].chats.push(c);
  }
  return groups.filter((g) => g.chats.length);
}

const about = (s: Conversation['scope']) => [s.courseId, s.materialId, s.projectId].map((x) => x ?? '').join('|');

/** Older copies of a chat with one question and one answer, asked again about the same thing. Saved chats never count. */
export function repeatedChats(chats: Conversation[]): Conversation[] {
  const seen = new Set<string>();
  return chats.filter((c) => {
    const key = `${c.title.trim().toLowerCase()}|${about(c.scope)}`;
    if (!seen.has(key)) {
      seen.add(key);
      return false;
    }
    return !c.saved && c.messages.length <= 2;
  });
}

/** The chat that already answers this question about the same course, file or project. */
export function answeredBefore(chats: Conversation[], question: string, scope: Conversation['scope']): Conversation | undefined {
  if (!scope.courseId && !scope.materialId && !scope.projectId) return undefined; // "What's due today?" needs a fresh answer
  const q = question.trim().toLowerCase();
  return chats.find((c) => {
    const [asked, answer] = c.messages;
    return asked?.role === 'user' && asked.text.trim().toLowerCase() === q && !!answer?.text && !answer.failed && !answer.stopped && about(c.scope) === about(scope);
  });
}

/** An answer as it reads on screen, for pasting: no stars, hashes or maths code. */
export function answerAsText(markdown: string): string {
  return latexToText(markdown)
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/^(\s*)[*-]\s+/gm, '$1• ')
    .trim();
}
