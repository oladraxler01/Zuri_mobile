import { ApiError, apiRequest } from '@/services/api-client';
import { flushQueue, onQueueChange, payloadTooLarge, retryable, share, type QueuedShare, type ShareBody } from '@/services/sharing-api';

jest.mock('@/services/api-client', () => {
  const actual = jest.requireActual('@/services/api-client');
  return { ...actual, apiRequest: jest.fn() };
});
jest.mock('@/utils/storage', () => ({ loadJSON: jest.fn().mockResolvedValue(undefined), saveJSON: jest.fn() }));
const req = apiRequest as jest.Mock;

const body: ShareBody = { course_id: 'lc_1', kind: 'notes', ref_type: 'inline', payload: { sections: [] }, title: 'Week 1' };

describe('sharing-api', () => {
  beforeEach(() => req.mockReset());

  it('knows what to retry', () => {
    expect(retryable(new ApiError('network', 'x'))).toBe(true);
    expect(retryable(new ApiError('server', 'x', { status: 503 }))).toBe(true);
    expect(retryable(new ApiError('server', 'x', { status: 422 }))).toBe(false);
    expect(retryable(new ApiError('server', 'x', { status: 403 }))).toBe(false);
  });

  it('queues offline and sends on flush', async () => {
    let q: QueuedShare[] = [];
    const stop = onQueueChange((x) => (q = x));
    expect(await share(body, false)).toBeNull();
    expect(q).toHaveLength(1);
    expect(req).not.toHaveBeenCalled();

    req.mockResolvedValueOnce({ id: 'sh_1' });
    expect(await flushQueue()).toBe(1);
    expect(req).toHaveBeenCalledWith('/academic/shared', { method: 'POST', body });
    expect(q).toHaveLength(0);
    stop();
  });

  it('keeps a refused share with its reason, and throws refusals when online', async () => {
    let q: QueuedShare[] = [];
    const stop = onQueueChange((x) => (q = x));
    await share(body, false);
    req.mockRejectedValueOnce(new ApiError('server', 'Join this course to share with it', { status: 403 }));
    expect(await flushQueue()).toBe(0);
    expect(q[0].error).toBe('Join this course to share with it');

    req.mockRejectedValueOnce(new ApiError('server', 'nope', { status: 422 }));
    await expect(share(body, true)).rejects.toThrow('nope');
    stop();
  });

  it('flags payloads that are too large', () => {
    expect(payloadTooLarge({ t: 'x'.repeat(10) })).toBe(false);
    expect(payloadTooLarge({ t: 'x'.repeat(300_000) })).toBe(true);
  });
});
