import { Platform, Share } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { Lecture } from '@/types/lecture';
import type { Material } from '@/types/material';
import type { ShareKind } from '@/services/sharing-api';
import { formatClock } from '@/utils/time';

/** Sending with WhatsApp, email or anything else on the phone. Words go as words, long ones and sounds as a file. */

type Source = { type: 'lecture'; lecture: Lecture } | { type: 'material'; material: Material };

/** Longer than this is a file: a chat message can't hold a whole transcript. */
const LONGEST_MESSAGE = 4000;

export function shareText(lecture: Lecture, kind: ShareKind): string {
  const a = lecture.analysis;
  if (!a) return '';
  if (kind === 'notes') return a.notes.map((n) => [n.heading, ...n.points.map((p) => `• ${p}`)].join('\n')).join('\n\n');
  if (kind === 'flashcards') return a.flashcards.map((c, i) => `${i + 1}. ${c.question}\n${c.answer}`).join('\n\n');
  if (kind === 'quiz')
    return a.questions
      .map((q, i) => [`${i + 1}. ${q.question}`, ...q.options.map((o, n) => `${String.fromCharCode(65 + n)}. ${o}`)].join('\n'))
      .join('\n\n');
  if (kind === 'transcript') return a.transcript.map((s) => `${formatClock(s.start)}  ${s.text}`).join('\n');
  return '';
}

const localFile = (src: Source, kind: ShareKind) =>
  src.type === 'material' ? src.material.uri : kind === 'recording' && !src.lecture.extraAudioUris?.length ? src.lecture.audioUri : undefined;

export function canSendWithOtherApp(src: Source, kind: ShareKind | null): boolean {
  if (!kind || Platform.OS === 'web') return false;
  return kind === 'file' || kind === 'recording' ? !!localFile(src, kind) : src.type === 'lecture' && !!shareText(src.lecture, kind);
}

/** A name every phone and app accepts. */
export const safeName = (name: string) => name.replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'Zuri';

async function sendFile(uri: string, title: string, mimeType?: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('This phone has no app to send it with.');
  await Sharing.shareAsync(uri, { dialogTitle: title, mimeType });
}

export async function sendWithOtherApp(src: Source, kind: ShareKind, title: string): Promise<void> {
  const uri = localFile(src, kind);
  if (kind === 'file' || kind === 'recording') {
    if (!uri || !new File(uri).exists) throw new Error('It’s no longer on this phone.');
    return sendFile(uri, title, src.type === 'material' ? src.material.mimeType : undefined);
  }
  if (src.type !== 'lecture') return;
  const text = `${title}\n\n${shareText(src.lecture, kind)}`;
  if (text.length <= LONGEST_MESSAGE) {
    await Share.share({ message: text });
    return;
  }
  const dir = new Directory(Paths.cache, 'sending');
  if (!dir.exists) dir.create({ intermediates: true });
  const file = new File(dir, `${safeName(title)}.txt`);
  if (file.exists) file.delete();
  file.create();
  await file.write(text);
  await sendFile(file.uri, title, 'text/plain');
}

/**
 * A file someone shared: fetched once, then it opens on the phone, also offline.
 * `link` is asked for only when the file isn't here yet.
 */
export async function openSharedFile(id: string, title: string, link: () => Promise<string>): Promise<void> {
  const dir = new Directory(Paths.cache, 'shared', safeName(id));
  let file = sharedFile(id);
  if (!file) {
    const url = await link();
    if (!dir.exists) dir.create({ intermediates: true });
    const ending = /\.[a-z0-9]{2,5}$/i;
    const inUrl = decodeURIComponent(url.split(/[?#]/)[0]).match(ending)?.[0] ?? '';
    // Written under another name first, so a download that stopped half-way is never taken for the file.
    const part = new File(dir, 'download.part');
    if (part.exists) part.delete();
    await File.downloadFileAsync(url, part);
    file = new File(dir, `${safeName(title.replace(ending, ''))}${title.match(ending)?.[0] ?? inUrl}`);
    if (file.exists) file.delete();
    await part.copy(file);
    part.delete();
  }
  if (await file.canPreview()) await file.preview({ title });
  else await sendFile(file.uri, title);
}

/** The shared file, if it's already on this phone. */
export function sharedFile(id: string): File | null {
  if (Platform.OS === 'web') return null;
  try {
    const dir = new Directory(Paths.cache, 'shared', safeName(id));
    if (!dir.exists) return null;
    return dir.list().find((f): f is File => f instanceof File && !f.name.endsWith('.part') && f.size > 0) ?? null;
  } catch {
    return null;
  }
}
