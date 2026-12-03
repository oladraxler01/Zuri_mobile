import { catchUpAll, handleSocketMessage, onRemoteChange, SYNC_AREAS, type SyncArea } from '../device-sync';

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));

const event = (event_type: string, data: Record<string, unknown> = {}) => JSON.stringify({ type: 'event', payload: { event_type, data } });

describe('sync events from the server', () => {
  const seen: { area: SyncArea; data: any }[] = [];
  let offs: (() => void)[] = [];
  beforeEach(() => {
    seen.length = 0;
    offs = SYNC_AREAS.map((area) => onRemoteChange(area, (data) => seen.push({ area, data })));
  });
  afterEach(() => offs.forEach((off) => off()));

  it('knows the Phase 3 areas', () => {
    expect(SYNC_AREAS).toEqual(expect.arrayContaining(['conversations', 'planner', 'feed', 'research', 'progress', 'materials', 'courses']));
  });

  it("runs the area's handler with the event data", () => {
    const data = { area: 'planner', op: 'upsert', ids: ['as_1'], device_id: 'web_x', at: '2026-12-03T10:00:00Z' };
    expect(handleSocketMessage(event('planner.changed', data), 'dev_me')).toBe('planner');
    expect(seen).toEqual([{ area: 'planner', data }]);
  });

  it('ignores an event this device caused', () => {
    expect(handleSocketMessage(event('conversations.changed', { device_id: 'dev_me' }), 'dev_me')).toBeNull();
    expect(seen).toEqual([]);
  });

  it('passes a progress reset through', () => {
    handleSocketMessage(event('progress.changed', { op: 'reset', ids: ['all'], device_id: 'web_x' }), 'dev_me');
    expect(seen[0]).toEqual({ area: 'progress', data: expect.objectContaining({ op: 'reset' }) });
  });

  it('ignores unknown areas, other message types and junk', () => {
    expect(handleSocketMessage(event('grades.changed'), 'dev_me')).toBeNull();
    expect(handleSocketMessage(JSON.stringify({ type: 'pong' }), 'dev_me')).toBeNull();
    expect(handleSocketMessage('not json', 'dev_me')).toBeNull();
    expect(seen).toEqual([]);
  });

  it('a reconnect catches up on every area', () => {
    catchUpAll();
    expect(seen.map((s) => s.area).sort()).toEqual([...SYNC_AREAS].sort());
    expect(seen.every((s) => s.data === undefined)).toBe(true);
  });
});
