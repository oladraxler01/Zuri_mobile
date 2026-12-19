/**
 * Cutting a long WAV file into shorter ones that each play on their own, so a
 * big recording uploads in pieces and picks up where it stopped.
 */

export interface WavInfo {
  /** The "fmt " chunk as it is in the file (header included), copied into every piece. */
  fmt: Uint8Array;
  dataOffset: number;
  dataBytes: number;
  /** Bytes per second of audio. */
  byteRate: number;
  /** Bytes per sample frame: a cut must fall on a multiple of this. */
  blockAlign: number;
}

const tag = (b: Uint8Array, at: number) => String.fromCharCode(b[at], b[at + 1], b[at + 2], b[at + 3]);
const u16 = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8);
const u32 = (b: Uint8Array, at: number) => (b[at] | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;

/** Read a WAV header from the start of a file. Null when it isn't a WAV we can cut safely. */
export function parseWav(head: Uint8Array, fileBytes: number): WavInfo | null {
  if (head.length < 44 || tag(head, 0) !== 'RIFF' || tag(head, 8) !== 'WAVE') return null;
  let fmt: Uint8Array | null = null;
  let at = 12;
  while (at + 8 <= head.length) {
    const size = u32(head, at + 4);
    if (tag(head, at) === 'fmt ' && at + 8 + size <= head.length) fmt = head.slice(at, at + 8 + size);
    if (tag(head, at) === 'data') {
      if (!fmt || fmt.length < 24) return null;
      const byteRate = u32(fmt, 16);
      const blockAlign = u16(fmt, 20);
      const dataOffset = at + 8;
      const rest = fileBytes - dataOffset;
      // A recorder that was cut off leaves the size as 0 or too big: trust the file.
      const dataBytes = size > 0 && size <= rest ? size : rest;
      return byteRate > 0 && blockAlign > 0 && dataBytes > 0 ? { fmt, dataOffset, dataBytes, byteRate, blockAlign } : null;
    }
    at += 8 + size + (size % 2);
  }
  return null;
}

export function wavHeader(fmt: Uint8Array, dataBytes: number): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(12 + fmt.length + 8);
  const view = new DataView(out.buffer);
  const write = (s: string, pos: number) => [...s].forEach((c, i) => (out[pos + i] = c.charCodeAt(0)));
  write('RIFF', 0);
  view.setUint32(4, out.length - 8 + dataBytes, true);
  write('WAVE', 8);
  out.set(fmt, 12);
  write('data', 12 + fmt.length);
  view.setUint32(16 + fmt.length, dataBytes, true);
  return out;
}

export interface WavPiece {
  /** Where this piece's audio starts in the file. */
  offset: number;
  audioBytes: number;
  startMs: number;
  durationMs: number;
}

/** Pieces of about `seconds` each. A short tail joins the piece before it. */
export function cutWav(info: WavInfo, seconds: number): WavPiece[] {
  const step = Math.floor((info.byteRate * seconds) / info.blockAlign) * info.blockAlign;
  const count = Math.max(1, Math.round(info.dataBytes / step));
  const ms = (bytes: number) => Math.round((bytes / info.byteRate) * 1000);
  return Array.from({ length: count }, (_, i) => {
    const from = i * step;
    const audioBytes = (i === count - 1 ? info.dataBytes : from + step) - from;
    return { offset: info.dataOffset + from, audioBytes, startMs: ms(from), durationMs: ms(audioBytes) };
  });
}
