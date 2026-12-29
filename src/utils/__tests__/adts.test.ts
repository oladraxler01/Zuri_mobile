import { AdtsReader, framesToSeconds, m4aHeader } from '@/utils/adts';

/** One 16 kHz mono AAC-LC frame holding `n` bytes of sound. */
const frame = (n: number, fill = 7) => {
  const len = n + 7;
  return [0xff, 0xf1, (1 << 6) | (8 << 2), (1 << 6) | (len >> 11), (len >> 3) & 255, ((len & 7) << 5) | 0x1f, 0xfc, ...new Array(n).fill(fill)];
};
const read = (bytes: number[], block: number) => {
  const r = new AdtsReader();
  const out: number[] = [];
  for (let i = 0; i < bytes.length; i += block) out.push(...r.push(new Uint8Array(bytes.slice(i, i + block)), i + block >= bytes.length));
  return { r, out };
};
const lecture = [...frame(200, 1), ...frame(300, 2), ...frame(250, 3)];

it('reads every frame, however the file is cut into blocks', () => {
  for (const block of [1, 13, 210, 5000]) {
    const { r, out } = read(lecture, block);
    expect(r.sizes).toEqual([200, 300, 250]);
    expect(out).toEqual([...new Array(200).fill(1), ...new Array(300).fill(2), ...new Array(250).fill(3)]);
    expect(framesToSeconds(r.sizes.length, r.format!)).toBeCloseTo(0.192);
  }
});

it('keeps everything up to the moment the phone killed the app', () => {
  expect(read(lecture.slice(0, -100), 64).r.sizes).toEqual([200, 300]);
});

it('steps over damage in the middle', () => {
  expect(read([...frame(200), 1, 2, 0xff, 0xf1, 9, ...frame(300), ...frame(250)], 64).r.sizes).toContain(250);
});

it('finds nothing in a file that is not one of ours', () => {
  expect(read(new Array(5000).fill(0), 512).r.format).toBeNull();
});

it('says in the .m4a where the sound starts and how long it is', () => {
  const { r } = read(lecture, 64);
  const head = m4aHeader(r.format!, r.sizes);
  const view = new DataView(head.buffer);
  expect(view.getUint32(head.length - 8)).toBe(750 + 8);
  const at = String.fromCharCode(...head).indexOf('stco');
  expect(view.getUint32(at + 12)).toBe(head.length);
});
