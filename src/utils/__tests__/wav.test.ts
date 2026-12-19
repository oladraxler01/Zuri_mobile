import { cutWav, parseWav, wavHeader } from '@/utils/wav';

/** 16 kHz, mono, 16-bit. */
const fmt = new Uint8Array([0x66, 0x6d, 0x74, 0x20, 16, 0, 0, 0, 1, 0, 1, 0, 0x80, 0x3e, 0, 0, 0, 0x7d, 0, 0, 2, 0, 16, 0]);

it('reads a header, also when another chunk comes before the audio', () => {
  const plain = wavHeader(fmt, 64_000);
  expect(parseWav(plain, plain.length + 64_000)).toMatchObject({ dataOffset: 44, dataBytes: 64_000, byteRate: 32_000, blockAlign: 2 });

  const filler = new Uint8Array([0x46, 0x4c, 0x4c, 0x52, 4, 0, 0, 0, 0, 0, 0, 0]);
  const mixed = new Uint8Array([...plain.slice(0, 36), ...filler, ...plain.slice(36)]);
  expect(parseWav(mixed, mixed.length + 64_000)).toMatchObject({ dataOffset: 56, dataBytes: 64_000 });
});

it('trusts the file size when the recorder was cut off, and refuses other files', () => {
  const unfinished = wavHeader(fmt, 0);
  expect(parseWav(unfinished, 44 + 1000)?.dataBytes).toBe(1000);
  const tooBig = wavHeader(fmt, 99_999_999);
  expect(parseWav(tooBig, 44 + 1000)?.dataBytes).toBe(1000);
  expect(parseWav(new Uint8Array(100), 100)).toBeNull();
  expect(parseWav(unfinished, 44)).toBeNull();
});

it('cuts an hour into pieces that cover every byte once', () => {
  const bytes = 32_000 * 3700 + 2; // an hour, 100 s and one sample
  const info = parseWav(wavHeader(fmt, bytes), 44 + bytes)!;
  const pieces = cutWav(info, 600);
  expect(pieces).toHaveLength(6); // the 100 s tail joins the last piece
  expect(pieces[0]).toEqual({ offset: 44, audioBytes: 19_200_000, startMs: 0, durationMs: 600_000 });
  expect(pieces[5].startMs).toBe(3_000_000);
  pieces.reduce((at, p) => {
    expect(p.offset).toBe(at);
    expect((p.offset - 44) % 2).toBe(0);
    return at + p.audioBytes;
  }, 44);
  expect(pieces.reduce((n, p) => n + p.audioBytes, 0)).toBe(bytes);
  // Each piece is a WAV of its own.
  const head = wavHeader(info.fmt, pieces[5].audioBytes);
  expect(parseWav(head, head.length + pieces[5].audioBytes)).toMatchObject({ dataBytes: pieces[5].audioBytes, byteRate: 32_000 });
});
