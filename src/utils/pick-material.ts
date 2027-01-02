import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import type { MaterialCategory } from '@/types/material';

export interface ChosenFile {
  uri: string;
  name: string;
  mimeType?: string;
  size?: number;
}

export function guessCategory(name: string): MaterialCategory {
  const n = name.toLowerCase();
  if (/past|pq|exam|question/.test(n)) return 'past-questions';
  if (/slide|ppt|lecture/.test(n)) return 'slides';
  return 'notes';
}

/** Open the system file picker. Null when the student backs out. */
export async function chooseFile(): Promise<ChosenFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    // Zuri's server can read PDF and text files for now. Word, PowerPoint and
    // photos come back once the backend supports them (BACKEND_REQUESTS #2).
    type: ['application/pdf', 'text/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled || !res.assets?.length) return null;
  const f = res.assets[0];
  return { uri: f.uri, name: f.name, mimeType: f.mimeType ?? undefined, size: f.size ?? undefined };
}

/** Open the system file picker, then the upload details screen. */
export async function pickAndUploadMaterial(courseId?: string) {
  const f = await chooseFile();
  if (!f) return;
  router.push({
    pathname: '/material/new',
    params: { uri: f.uri, name: f.name, mimeType: f.mimeType ?? '', size: String(f.size ?? 0), courseId: courseId ?? '' },
  } as any);
}
