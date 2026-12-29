/**
 * Lectures are recorded as ADTS (.aac): a plain run of small frames, each readable by itself, so the file
 * is good up to the last moment even when the phone kills the app. An .m4a is only readable once it has been
 * closed properly. ADTS has no index though, so players can't jump around in it: when the recording is done
 * the same sound is wrapped as an .m4a (nothing is re-encoded).
 */

export interface AacFormat {
  /** MPEG-4 object type; 2 is AAC-LC. */
  objectType: number;
  rateIndex: number;
  channels: number;
}

const RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];
const FRAME_SAMPLES = 1024;
const FRAMES_PER_CHUNK = 64;

export const sampleRate = (f: AacFormat) => RATES[f.rateIndex];
export const framesToSeconds = (frames: number, f: AacFormat) => (frames * FRAME_SAMPLES) / sampleRate(f);

interface Header {
  format: AacFormat;
  header: number;
  length: number;
}

function readHeader(b: Uint8Array, at: number): Header | null {
  if (b[at] !== 0xff || (b[at + 1] & 0xf6) !== 0xf0) return null;
  const rateIndex = (b[at + 2] >> 2) & 0xf;
  const header = b[at + 1] & 1 ? 7 : 9;
  const length = ((b[at + 3] & 3) << 11) | (b[at + 4] << 3) | (b[at + 5] >> 5);
  const channels = ((b[at + 2] & 1) << 2) | (b[at + 3] >> 6);
  if (rateIndex >= RATES.length || !channels || length <= header) return null;
  return { format: { objectType: (b[at + 2] >> 6) + 1, rateIndex, channels }, header, length };
}

const same = (a: AacFormat, b: AacFormat) => a.objectType === b.objectType && a.rateIndex === b.rateIndex && a.channels === b.channels;

/** Reads ADTS a block at a time. Skips damaged bytes, and drops a last frame that was cut off. */
export class AdtsReader {
  format: AacFormat | null = null;
  /** Bytes of sound in each frame. */
  readonly sizes: number[] = [];
  private rest: Uint8Array = new Uint8Array(0);

  /** Returns the sound in this block, without the frame headers. Pass `last` with the final block. */
  push(block: Uint8Array, last = false): Uint8Array<ArrayBuffer> {
    const b = new Uint8Array(this.rest.length + block.length);
    b.set(this.rest);
    b.set(block, this.rest.length);
    const out = new Uint8Array(b.length);
    let filled = 0;
    let at = 0;
    while (at + 7 <= b.length) {
      const h = readHeader(b, at);
      if (!h || (this.format && !same(this.format, h.format))) {
        at += 1;
        continue;
      }
      const end = at + h.length;
      if (end + 7 > b.length) {
        // The next frame's header isn't here yet to confirm this one.
        if (!last) break;
        // At the very end: a whole last frame, or the start of one that was cut off. Anything else isn't a frame.
        if (end > b.length || (end < b.length && b[end] !== 0xff)) {
          at += 1;
          continue;
        }
      } else if (!readHeader(b, end)) {
        at += 1;
        continue;
      }
      this.format ??= h.format;
      out.set(b.subarray(at + h.header, end), filled);
      filled += h.length - h.header;
      this.sizes.push(h.length - h.header);
      at = end;
    }
    this.rest = b.slice(at);
    return out.slice(0, filled);
  }
}

// ─── .m4a ──────────────────────────────────────────────────────────────

const u16 = (n: number) => [(n >>> 8) & 255, n & 255];
const u32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const text = (s: string) => [...s].map((c) => c.charCodeAt(0));
const zeros = (n: number) => new Array<number>(n).fill(0);
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32);

function box(type: string, ...parts: ArrayLike<number>[]): Uint8Array<ArrayBuffer> {
  const size = parts.reduce((n, p) => n + p.length, 8);
  const out = new Uint8Array(size);
  out.set([...u32(size), ...text(type)]);
  let at = 8;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function table(values: number[]): Uint8Array {
  const out = new Uint8Array(values.length * 4);
  const view = new DataView(out.buffer);
  values.forEach((v, i) => view.setUint32(i * 4, v));
  return out;
}

/** Everything in the .m4a that comes before the sound. The sound of every frame follows it, in order. */
export function m4aHeader(format: AacFormat, sizes: number[]): Uint8Array<ArrayBuffer> {
  const rate = sampleRate(format);
  const duration = sizes.length * FRAME_SAMPLES;
  const soundBytes = sizes.reduce((n, s) => n + s, 0);
  const config = [(format.objectType << 3) | (format.rateIndex >> 1), ((format.rateIndex & 1) << 7) | (format.channels << 3)];
  const bitrate = Math.round((soundBytes * 8 * rate) / Math.max(1, duration));

  const decoder = [0x04, 13 + 2 + config.length, 0x40, 0x15, 0, 0, 0, ...u32(bitrate), ...u32(bitrate), 0x05, config.length, ...config];
  const es = [0x03, 3 + decoder.length + 3, ...u16(1), 0, ...decoder, 0x06, 1, 2];
  const mp4a = box('mp4a', zeros(6), u16(1), zeros(8), u16(format.channels), u16(16), zeros(4), u32(rate < 65536 ? rate * 65536 : 0), box('esds', zeros(4), es));

  const full = Math.floor(sizes.length / FRAMES_PER_CHUNK);
  const over = sizes.length % FRAMES_PER_CHUNK;
  const runs = [...(full ? [1, FRAMES_PER_CHUNK, 1] : []), ...(over ? [full + 1, over, 1] : [])];

  const moov = (soundAt: number) => {
    const chunks: number[] = [];
    let at = soundAt;
    sizes.forEach((s, i) => {
      if (i % FRAMES_PER_CHUNK === 0) chunks.push(at);
      at += s;
    });
    const stbl = box(
      'stbl',
      box('stsd', zeros(4), u32(1), mp4a),
      box('stts', zeros(4), u32(1), u32(sizes.length), u32(FRAME_SAMPLES)),
      box('stsc', zeros(4), u32(runs.length / 3), table(runs)),
      box('stsz', zeros(4), u32(0), u32(sizes.length), table(sizes)),
      box('stco', zeros(4), u32(chunks.length), table(chunks)),
    );
    const minf = box('minf', box('smhd', zeros(8)), box('dinf', box('dref', zeros(4), u32(1), box('url ', [0, 0, 0, 1]))), stbl);
    const mdia = box(
      'mdia',
      box('mdhd', zeros(12), u32(rate), u32(duration), u16(0x55c4), u16(0)),
      box('hdlr', zeros(8), text('soun'), zeros(12), text('Sound'), [0]),
      minf,
    );
    const tkhd = box('tkhd', [0, 0, 0, 7], zeros(8), u32(1), zeros(4), u32(duration), zeros(8), u16(0), u16(0), u16(0x0100), u16(0), MATRIX, zeros(8));
    const mvhd = box('mvhd', zeros(12), u32(rate), u32(duration), u32(0x10000), u16(0x0100), zeros(10), MATRIX, zeros(24), u32(2));
    return box('moov', mvhd, box('trak', tkhd, mdia));
  };

  const ftyp = box('ftyp', text('M4A '), u32(0), text('M4A mp42isom'));
  // The index says where the sound starts, which depends on the index's own (fixed) length.
  const soundAt = ftyp.length + moov(0).length + 8;
  const index = moov(soundAt);
  const out = new Uint8Array(soundAt);
  out.set(ftyp);
  out.set(index, ftyp.length);
  out.set([...u32(soundBytes + 8), ...text('mdat')], soundAt - 8);
  return out;
}
