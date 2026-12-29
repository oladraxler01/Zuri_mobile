import { File, FileMode } from 'expo-file-system';
import { AdtsReader, framesToSeconds, m4aHeader } from '@/utils/adts';

const BLOCK = 256 * 1024;

async function eachBlock(file: File, fn: (block: Uint8Array, last: boolean) => Promise<void> | void) {
  const from = file.open(FileMode.ReadOnly);
  try {
    let left = file.size;
    while (left > 0) {
      const block = await from.readBytes(Math.min(BLOCK, left));
      if (!block.length) break;
      left -= block.length;
      await fn(block, left <= 0);
    }
  } finally {
    from.close();
  }
}

export interface FinishedAudio {
  uri: string;
  /** Length of the sound itself; missing when the file isn't one we can measure. */
  seconds?: number;
}

/**
 * Turn a recording into a file every player can jump around in (see utils/adts). Whatever goes wrong, the
 * recording as it was is returned: it still plays and uploads, and it is only deleted once the new one is whole.
 */
export async function finishAudio(uri: string): Promise<FinishedAudio> {
  if (!/\.aac$/i.test(uri)) return { uri };
  let seconds: number | undefined;
  let made: File | null = null;
  try {
    const source = new File(uri);
    const scan = new AdtsReader();
    await eachBlock(source, (b, last) => void scan.push(b, last));
    if (!scan.format || !scan.sizes.length) return { uri };
    seconds = framesToSeconds(scan.sizes.length, scan.format);

    const head = m4aHeader(scan.format, scan.sizes);
    made = new File(uri.replace(/\.aac$/i, '.m4a'));
    if (made.exists) made.delete();
    made.create();
    const to = made.open(FileMode.WriteOnly);
    let written = 0;
    try {
      await to.writeBytes(head);
      const again = new AdtsReader();
      await eachBlock(source, async (b, last) => {
        const sound = again.push(b, last);
        if (sound.length) await to.writeBytes(sound);
        written += sound.length;
      });
    } finally {
      to.close();
    }
    const sound = scan.sizes.reduce((n, s) => n + s, 0);
    if (written !== sound || new File(made.uri).size !== head.length + sound) throw new Error('The new file is incomplete');
    try {
      source.delete();
    } catch {
      // two copies are better than none
    }
    return { uri: made.uri, seconds };
  } catch (e) {
    console.warn('[recording] keeping the recording as it was written', e);
    try {
      if (made?.exists) made.delete();
    } catch {
      // nothing more to clean up
    }
    return { uri, seconds };
  }
}
