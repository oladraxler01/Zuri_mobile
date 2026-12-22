/** Notes for a lecture transcribed on the phone are made from the text the phone has. */
import { ApiError, apiRequest } from '@/services/api-client';
import { processTranscript } from '@/services/lecture-api';

const mockUpload = jest.fn(async (..._a: unknown[]) => ({ status: 200 }));
jest.mock('expo-file-system', () => ({
  File: jest.fn(() => ({ exists: false, write: jest.fn(), delete: jest.fn(), uri: 'file:///cache/t.txt', upload: (...a: unknown[]) => mockUpload(...a) })),
  Paths: { cache: 'cache' },
  UploadType: { BINARY_CONTENT: 0 },
}));
jest.mock('@/services/api-config', () => ({ API_BASE: 'https://api.example.invalid', isBackendConfigured: true }));
jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn() }));

const request = apiRequest as jest.Mock;
const words = 'A process is a program in execution and the scheduler decides which one runs next on the processor. '.repeat(3);
const input = {
  segments: [{ start: 0, end: 60, text: words }],
  courseCode: 'CSC 405',
  courseTitle: 'Operating Systems',
  durationSeconds: 60,
  createdAt: '2026-12-22T10:00:00Z',
};

/** A server whose material is `status`; `arrived` = the file is on storage. */
function server(state: { status: string; arrived: boolean; failCreate?: ApiError; failGet?: ApiError }) {
  const ai: any[] = [];
  request.mockReset().mockImplementation(async (path: string, opts: any = {}) => {
    if (path === '/ai/execute') {
      ai.push(opts.body);
      if (opts.body.operation === 'reading.analyse')
        return { status: 'COMPLETED', result: { summary: 'About processes.', key_takeaways: ['Scheduling'], vocab_terms: [] } };
      return { status: 'COMPLETED', result: { questions: [], flashcards: [{ front: 'Process?', back: 'A running program' }] } };
    }
    if (path === '/materials') {
      if (state.failCreate) throw state.failCreate;
      return { data: { id: 'm1' } };
    }
    if (path.endsWith('/presign')) return { data: { url: 'https://storage.example.invalid/x' } };
    if (path === '/webhooks/material-uploaded') {
      if (!state.arrived && !mockUpload.mock.calls.length) throw new ApiError('server', 'not uploaded', { status: 409 });
      state.status = 'processing';
      return {};
    }
    if (path === '/materials/m1') {
      if (state.failGet) throw state.failGet;
      return { data: { id: 'm1', processing_status: state.status } };
    }
    return {};
  });
  return ai;
}

beforeEach(() => mockUpload.mockClear());

it('makes notes from the transcript while the server is still reading the file', async () => {
  const ai = server({ status: 'pending', arrived: false });
  const out = await processTranscript(input, () => {});
  expect(out).toMatchObject({ summary: 'About processes.', flashcards: [{ question: 'Process?' }] });
  expect(out.notesPending).toBeUndefined();
  expect(ai).toHaveLength(3);
  for (const body of ai) {
    expect(body.input.document_text).toContain('A process is a program');
    expect(body.input.material_id).toBeUndefined();
  }
});

it('sends the file on a retry when the first try only got as far as the record', async () => {
  server({ status: 'pending', arrived: false });
  const out = await processTranscript({ ...input, serverId: 'm1' }, () => {});
  expect(mockUpload).toHaveBeenCalledTimes(1);
  expect(request.mock.calls.some(([path]) => path === '/materials')).toBe(false); // no second record
  expect(out.summary).toBe('About processes.');
});

it('does not send a file the server already has again', async () => {
  server({ status: 'completed', arrived: true });
  await processTranscript({ ...input, serverId: 'm1' }, () => {});
  expect(mockUpload).not.toHaveBeenCalled();
});

it('still makes notes when the server could not read the file or lost the record', async () => {
  server({ status: 'failed', arrived: true });
  expect((await processTranscript({ ...input, serverId: 'm1' }, () => {})).summary).toBe('About processes.');
  server({ status: 'x', arrived: true, failGet: new ApiError('server', 'Not found', { status: 404 }) });
  expect((await processTranscript({ ...input, serverId: 'm1' }, () => {})).summary).toBe('About processes.');
});

it('waits for a connection instead of giving up', async () => {
  const ai = server({ status: 'pending', arrived: false, failCreate: new ApiError('network', 'No connection') });
  await expect(processTranscript(input, () => {})).rejects.toMatchObject({ kind: 'network' });
  expect(ai).toHaveLength(0);
});
