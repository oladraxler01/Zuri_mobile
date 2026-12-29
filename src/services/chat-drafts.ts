import type { ChatFile } from '@/services/chat-files';
import { onReset } from '@/utils/reset';
import { loadJSON, saveJSON, STORAGE_KEYS } from '@/utils/storage';

/** What was typed or attached but not sent, per chat. Still there after the app is closed. */
export interface Draft {
  text: string;
  files?: ChatFile[];
}

const KEPT = 20;
let drafts = new Map<string, Draft>();
let loading: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
/** Goes up on every reset, so a slow read can't bring back the last account's words. */
let turn = 0;

const write = () => {
  timer = null;
  saveJSON(STORAGE_KEYS.chatDrafts, [...drafts]);
};

onReset(() => {
  turn++;
  drafts = new Map();
  if (timer) clearTimeout(timer);
  timer = null;
  loading = Promise.resolve();
});

export function loadDrafts(): Promise<void> {
  const mine = turn;
  loading ??= loadJSON<[string, Draft][]>(STORAGE_KEYS.chatDrafts).then((saved) => {
    if (mine !== turn || !Array.isArray(saved)) return;
    // Anything typed while this was being read is newer.
    drafts = new Map([...saved.filter((d) => Array.isArray(d) && typeof d[1]?.text === 'string'), ...drafts]);
  });
  return loading;
}

export const getDraft = (key: string): Draft => drafts.get(key) ?? { text: '' };

export function setDraft(key: string, draft: Draft): void {
  drafts.delete(key); // so it goes to the end: the newest are kept
  if (draft.text || draft.files?.length) drafts.set(key, draft);
  while (drafts.size > KEPT) drafts.delete(drafts.keys().next().value!);
  // Not on every letter, but soon enough that closing the app loses nothing much.
  timer ??= setTimeout(write, 300);
}

/** Tests only: forget what is in memory, as closing the app does. */
export function closeDrafts(): void {
  if (timer) write();
  drafts = new Map();
  loading = null;
}
