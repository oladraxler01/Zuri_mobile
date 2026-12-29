import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { readFileAsBase64 } from '@/services/timetable-import-api';

/**
 * Photos and files sent with a chat question. They stay on this phone (in the cache) and go
 * to the server only with a question; it reads them and keeps nothing.
 * Server: backend docs/integration/CHAT_FILES_API.md.
 */
export interface ChatFile {
  uri: string;
  name: string;
  mime: string;
}

export const MAX_CHAT_FILES = 3;
const MAX_BYTES = 6 * 1024 * 1024;
/** Long side of a sent photo: small handwriting stays readable, and it is about 300 KB on mobile data. */
const PHOTO_SIDE = 1800;
const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** A reason the student can act on. */
export class ChatFileProblem extends Error {}

export const isPhoto = (f: Pick<ChatFile, 'mime'>) => f.mime.startsWith('image/');

let count = 0;
/** Our own copy, so it can still be sent with a follow-up. Cleared with the account's data (utils/reset). */
function keep(uri: string, name: string): string {
  if (Platform.OS === 'web') return uri;
  try {
    const dir = new Directory(Paths.cache, 'chat-files');
    if (!dir.exists) dir.create({ intermediates: true });
    const copy = new File(dir, `${Date.now().toString(36)}-${count++}-${name.replace(/[^\w.-]+/g, '_').slice(-60)}`);
    new File(uri).copy(copy);
    return copy.uri;
  } catch {
    return uri;
  }
}

/** Turned the right way up, made smaller, and always JPEG (iPhone photos are HEIC, which the server can't open). */
async function photo(asset: { uri: string; width?: number; height?: number; fileName?: string | null }, n: number): Promise<ChatFile> {
  try {
    const work = ImageManipulator.manipulate(asset.uri);
    const { width = 0, height = 0 } = asset;
    if (Math.max(width, height) > PHOTO_SIDE) work.resize(width >= height ? { width: PHOTO_SIDE } : { height: PHOTO_SIDE });
    const done = await (await work.renderAsync()).saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
    const name = `${(asset.fileName ?? `Photo ${n}`).replace(/\.\w+$/, '')}.jpg`;
    return { uri: keep(done.uri, name), name, mime: 'image/jpeg' };
  } catch {
    throw new ChatFileProblem('That photo couldn’t be opened. Try another one.');
  }
}

/** Photos from the camera or the gallery. Empty when the student backs out. */
export async function pickPhotos(from: 'camera' | 'gallery', room: number): Promise<ChatFile[]> {
  if (from === 'camera') {
    const { granted } = await ImagePicker.requestCameraPermissionsAsync();
    if (!granted) throw new ChatFileProblem('Zuri can’t use the camera. Allow it in your phone’s settings, or choose a photo instead.');
  }
  const res =
    from === 'camera'
      ? await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 })
      : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: room > 1, selectionLimit: room });
  if (res.canceled) return [];
  // One at a time: three full-size photos at once can run an older phone out of memory.
  const out: ChatFile[] = [];
  for (const a of res.assets.slice(0, room)) out.push(await photo(a, out.length + 1));
  return out;
}

/** One PDF, Word or text file, or a photo kept as a file. */
export async function pickFile(): Promise<ChatFile[]> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', WORD, 'text/*', 'image/*'], copyToCacheDirectory: true, multiple: false });
  const f = res.canceled ? undefined : res.assets?.[0];
  if (!f) return [];
  const mime = f.mimeType ?? '';
  if (mime.startsWith('image/')) return [await photo({ uri: f.uri, fileName: f.name }, 1)];
  if ((f.size ?? 0) > MAX_BYTES) throw new ChatFileProblem(`${f.name} is over 6 MB. Upload it to your files, then ask about it there.`);
  if (f.size === 0) throw new ChatFileProblem(`${f.name} is empty.`);
  return [{ uri: keep(f.uri, f.name), name: f.name, mime }];
}

export interface SentFile {
  name: string;
  mime_type: string;
  data: string;
}

/** The files as the server takes them. */
export async function readChatFiles(files: ChatFile[]): Promise<SentFile[]> {
  const out: SentFile[] = [];
  for (const f of files) {
    let data: string;
    try {
      data = (await readFileAsBase64(f.uri)).replace(/^data:[^,]*,/, '');
    } catch {
      throw new ChatFileProblem(`${f.name} isn’t on this phone any more. Attach it again.`);
    }
    out.push({ name: f.name, mime_type: f.mime, data });
  }
  return out;
}
