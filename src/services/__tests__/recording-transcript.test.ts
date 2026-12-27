import { ApiError, apiRequest } from '@/services/api-client';
import { NO_TRANSCRIPT, recordingTranscript } from '@/services/recording-transcript';

jest.mock('@/services/api-client', () => ({ ...jest.requireActual('@/services/api-client'), apiRequest: jest.fn() }));
const api = apiRequest as jest.Mock;
beforeEach(() => api.mockReset());

it('asks with POST, looks with GET', async () => {
  api.mockResolvedValue({ status: 'processing', error: null, transcript: [] });
  expect(await recordingTranscript('lec_1', true)).toEqual({ status: 'processing' });
  await recordingTranscript('lec_1', false);
  expect(api.mock.calls).toEqual([
    ['/academic/recordings/lec_1/transcript', { method: 'POST' }],
    ['/academic/recordings/lec_1/transcript', { method: 'GET' }],
  ]);
});

it('gives the words with their times', async () => {
  api.mockResolvedValue({ status: 'ready', error: null, transcript: [{ start: 1, end: 4, text: 'Hello', low_confidence: true }] });
  expect(await recordingTranscript('lec_1', false)).toEqual({ status: 'ready', segments: [{ start: 1, end: 4, text: 'Hello' }] });
});

it('passes on the reason of a failure', async () => {
  api.mockResolvedValue({ status: 'failed', error: 'No speech was heard in this recording.', transcript: [] });
  expect(await recordingTranscript('lec_1', false)).toEqual({ status: 'failed', error: 'No speech was heard in this recording.' });
});

it('explains a server without transcripts, and leaves other errors to the caller', async () => {
  api.mockRejectedValueOnce(Object.assign(Object.create(ApiError.prototype), { status: 404 }));
  expect(await recordingTranscript('lec_1', true)).toEqual({ status: 'failed', error: NO_TRANSCRIPT });
  const offline = Object.assign(Object.create(ApiError.prototype), { kind: 'network' });
  api.mockRejectedValueOnce(offline);
  await expect(recordingTranscript('lec_1', true)).rejects.toBe(offline);
});
