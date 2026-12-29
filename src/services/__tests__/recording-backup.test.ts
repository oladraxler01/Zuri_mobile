import { ApiError, apiRequest } from '@/services/api-client';
import { backUpRecording, backupFailure, flushRemovals, queueRemoval } from '@/services/recording-backup';
import { deleteServerMaterial } from '@/services/upload-api';
import { parseWav, wavHeader } from '@/utils/wav';
import type { Lecture } from '@/types/lecture';

const mockDisk = new Map<string, Uint8Array>();
const mockUploads: { url: string; bytes: Uint8Array; headers: Record<string, string> }[] = [];
let mockUploadStatus: (n: number) => number = () => 200;

jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    get exists() {
      return mockDisk.has(this.uri);
    }
    get size() {
      return mockDisk.get(this.uri)?.length ?? 0;
    }
    get extension() {
      return this.uri.slice(this.uri.lastIndexOf('.'));
    }
    create() {
      mockDisk.set(this.uri, new Uint8Array(0));
    }
    delete() {
      mockDisk.delete(this.uri);
    }
    open() {
      const uri = this.uri;
      return {
        offset: 0,
        close() {},
        async readBytes(n: number) {
          const out = mockDisk.get(uri)!.slice(this.offset, this.offset + n);
          this.offset += out.length;
          return out;
        },
        async writeBytes(b: Uint8Array) {
          const old = mockDisk.get(uri)!;
          const next = new Uint8Array(old.length + b.length);
          next.set(old);
          next.set(b, old.length);
          mockDisk.set(uri, next);
        },
      };
    }
    async upload(url: string, opts: { headers: Record<string, string> }) {
      const status = mockUploadStatus(mockUploads.length);
      if (status === 0) throw new Error('connection lost');
      mockUploads.push({ url, bytes: mockDisk.get(this.uri)!, headers: opts.headers });
      return { status, body: '', headers: {} };
    }
  }
  return { File, FileMode: { ReadOnly: 'r', WriteOnly: 'w' }, UploadType: { BINARY_CONTENT: 0 }, Paths: { cache: 'cache', document: 'docs' } };
});
jest.mock('@/services/api-client', () => ({
  ...jest.requireActual('@/services/api-client'),
  apiRequest: jest.fn(),
  requireAccessToken: jest.fn().mockResolvedValue('tok'),
}));
jest.mock('@/services/upload-api', () => ({ deleteServerMaterial: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@/utils/storage', () => ({ ...jest.requireActual('@/utils/storage'), loadJSON: jest.fn().mockResolvedValue(undefined), saveJSON: jest.fn() }));
const req = apiRequest as jest.Mock;

/** A server that behaves like the real one: it only confirms a part that arrived whole. */
function server() {
  let rec: any = null;
  const dto = () => JSON.parse(JSON.stringify(rec));
  req.mockImplementation(async (path: string, opts: any = {}) => {
    const part = path.match(/parts\/(\d+)\/(.+)$/);
    if (path === '/academic/recordings') {
      rec ??= {
        id: 'pr_1',
        status: 'uploading',
        audio_deleted_at: null,
        retention_until: '2027-01-18T00:00:00Z',
        parts: opts.body.parts.map((p: any, seq: number) => ({ seq, bytes: p.bytes, uploaded: false })),
      };
      return dto();
    }
    if (part?.[2] === 'upload-url') {
      const p = rec.parts[+part[1]];
      return p.uploaded ? { uploaded: true, direct: false, url: null } : { uploaded: false, direct: true, url: `https://r2.test/${part[1]}` };
    }
    if (part?.[2] === 'complete') {
      const p = rec.parts[+part[1]];
      const got = mockUploads.filter((u) => u.url === `https://r2.test/${part[1]}`).pop();
      if (got?.bytes.length !== p.bytes) throw new ApiError('server', 'send it again', { status: 409 });
      p.uploaded = true;
      if (rec.parts.every((x: any) => x.uploaded)) rec.status = 'ready';
      return dto();
    }
    return dto();
  });
}

const fmt = new Uint8Array([0x66, 0x6d, 0x74, 0x20, 16, 0, 0, 0, 1, 0, 1, 0, 100, 0, 0, 0, 200, 0, 0, 0, 2, 0, 16, 0]); // 200 bytes a second
const lecture = (over: Partial<Lecture> = {}): Lecture =>
  ({
    id: 'lec_1',
    courseCode: 'CSC 301',
    courseTitle: 'Algorithms',
    createdAt: '2026-12-01T10:00:00Z',
    durationSeconds: 1800,
    audioUri: 'docs/lectures/lec_1.wav',
    status: 'ready',
    ...over,
  }) as Lecture;

const audio = Uint8Array.from({ length: 200 * 1800 }, (_, i) => i % 251);
beforeEach(() => {
  mockDisk.clear();
  mockUploads.length = 0;
  mockUploadStatus = () => 200;
  req.mockReset();
  mockDisk.set('docs/lectures/lec_1.wav', new Uint8Array([...wavHeader(fmt, audio.length), ...audio]));
  server();
});

it('carries on after a lost connection, sending only what is missing', async () => {
  mockUploadStatus = (n) => (n === 1 ? 0 : 200);
  const lost = await backUpRecording(
    lecture(),
    'Sorting',
    () => true,
    () => {},
  ).catch((e) => e);
  expect(backupFailure(lost)).toBe('retry');
  expect(mockDisk.has('docs/lectures/lec_1.wav')).toBe(true);

  mockUploadStatus = () => 200;
  const seen: number[] = [];
  const done = await backUpRecording(
    lecture(),
    'Sorting',
    () => true,
    (f) => seen.push(f),
  );
  expect(done).toEqual({ id: 'pr_1', until: '2027-01-18T00:00:00Z' });
  expect(mockUploads.map((u) => u.url)).toEqual(['https://r2.test/0', 'https://r2.test/1', 'https://r2.test/2']);
  expect(seen[0]).toBeCloseTo(1 / 3, 2);
  expect(seen.at(-1)).toBe(1);

  // The pieces are playable files that add up to the whole recording.
  const back = mockUploads.flatMap((u) => {
    const info = parseWav(u.bytes, u.bytes.length)!;
    return [...u.bytes.slice(info.dataOffset)];
  });
  expect(back).toEqual([...audio]);
  // No sign-in token goes to storage, the temporary pieces are gone, the recording isn't.
  expect(mockUploads[0].headers.Authorization).toBeUndefined();
  expect([...mockDisk.keys()]).toEqual(['docs/lectures/lec_1.wav']);
});

it('is not done until the server confirms', async () => {
  mockUploadStatus = () => 500;
  expect(
    backupFailure(
      await backUpRecording(
        lecture(),
        't',
        () => true,
        () => {},
      ).catch((e) => e),
    ),
  ).toBe('retry');
});

it('stops between pieces when it is no longer wanted', async () => {
  expect(
    await backUpRecording(
      lecture(),
      't',
      () => mockUploads.length < 1,
      () => {},
    ),
  ).toBeNull();
  expect(mockUploads).toHaveLength(1);
});

it('sends several files whole, with where each one starts', async () => {
  mockDisk.set('a.m4a', new Uint8Array(50));
  mockDisk.set('b.m4a', new Uint8Array(70));
  await backUpRecording(
    lecture({ audioUri: 'a.m4a', extraAudioUris: ['gone.m4a', 'b.m4a'], audioPartStarts: [0, 60, 90] }),
    't',
    () => true,
    () => {},
  );
  expect(req.mock.calls[0][1].body.parts).toEqual([
    { bytes: 50, mime_type: 'audio/mp4', start_ms: 0, duration_ms: 0 },
    { bytes: 70, mime_type: 'audio/mp4', start_ms: 90_000, duration_ms: 0 },
  ]);
});

it('knows what to retry, what is off, and what the person must hear about', async () => {
  const api = (status: number) => new ApiError('server', 'x', { status });
  expect([503, 409, 429].map((s) => backupFailure(api(s)))).toEqual(['retry', 'retry', 'retry']);
  expect(backupFailure(api(404))).toBe('off');
  expect([403, 410, 413].map((s) => backupFailure(api(s)))).toEqual(['refused', 'refused', 'refused']);
  expect(
    backupFailure(
      await backUpRecording(
        lecture({ audioUri: 'gone.wav' }),
        't',
        () => true,
        () => {},
      ).catch((e) => e),
    ),
  ).toBe('refused');
});

it('keeps a deletion until the server has done it', async () => {
  await queueRemoval({ lectureId: 'lec_1', materialId: 'm1' });
  await queueRemoval({ lectureId: 'lec_2' });
  req.mockReset();
  req.mockRejectedValueOnce(new ApiError('network', 'offline')).mockRejectedValueOnce(new ApiError('server', 'gone', { status: 404 }));
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  await flushRemovals();
  req.mockReset();
  req.mockResolvedValue({ deleted: true });
  await flushRemovals();
  expect(req.mock.calls).toEqual([['/academic/recordings/lec_1', { method: 'DELETE' }]]);
  expect(deleteServerMaterial).toHaveBeenCalledWith('m1');
  await flushRemovals();
  expect(req).toHaveBeenCalledTimes(1);
});
