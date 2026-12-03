import { apiRequest, ApiError } from '@/services/api-client';
import type { Conversation } from '@/context/conversations-context';
import type { ProgressEvent } from '@/context/progress-context';
import type { Assessment } from '@/types/planner';
import type { Store } from '../common';
import { createConversationsAdapter } from '../conversations';
import { createPlannerAdapter, type CourseResolver, type PlannerData } from '../planner';
import { createFeedAdapter, mergeFeedState, type FeedState } from '../feed';
import { createResearchAdapter, type ResearchState } from '../research';
import { createProgressAdapter } from '../progress';

jest.mock('expo-file-system', () => ({ Directory: jest.fn(), Paths: {} }));
jest.mock('@/services/api-client', () => {
  const actual = jest.requireActual('@/services/api-client');
  return { ...actual, apiRequest: jest.fn() };
});

const api = apiRequest as jest.Mock;
const calls = () => api.mock.calls.map(([path, opts]) => ({ path, method: opts?.method ?? 'GET', body: opts?.body, query: opts?.query }));

function memStore<S>(initial: S): Store<S> & { value: S } {
  const s = {
    value: initial,
    get: () => s.value,
    set: (f: (x: S) => S) => {
      s.value = f(s.value);
    },
  };
  return s;
}

beforeEach(() => {
  api.mockReset();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

const conv = (n: number, extra: Partial<Conversation> = {}): Conversation => ({
  id: `cv_${n}`,
  title: `Chat ${n}`,
  scope: { mode: 'everything' },
  messages: [
    { role: 'user', text: `q${n}` },
    { role: 'zuri', text: `a${n}` },
  ],
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: `2026-12-01T00:00:${String(n % 60).padStart(2, '0')}Z`,
  saved: false,
  ...extra,
});

describe('conversations', () => {
  it('uploads in batches of 50, in the phone shape, and remembers server ids', async () => {
    const store = memStore(Array.from({ length: 120 }, (_, i) => conv(i)));
    api.mockImplementation(async (_p, o) => ({
      created: o.body.conversations.length,
      skipped: 0,
      items: o.body.conversations.map((c: any) => ({ client_id: c.id, id: `srv_${c.id}`, status: 'created' })),
    }));
    await createConversationsAdapter(store).upload();
    expect(calls().map((c) => [c.path, c.body.conversations.length])).toEqual([
      ['/conversations/import', 50],
      ['/conversations/import', 50],
      ['/conversations/import', 20],
    ]);
    const first = calls()[0].body.conversations[0];
    expect(first).toEqual(expect.objectContaining({ id: 'cv_0', createdAt: expect.any(String), updatedAt: expect.any(String) }));
    expect(first.messages[1].role).toBe('zuri'); // the import takes the phone's roles
    expect(store.value[0].serverId).toBe('srv_cv_0');
    expect(store.value[0].messages.every((m) => m.synced)).toBe(true);
  });

  it('fails the upload when a batch fails (so the flag is not set)', async () => {
    const store = memStore(Array.from({ length: 60 }, (_, i) => conv(i)));
    api.mockResolvedValueOnce({ items: [] }).mockRejectedValueOnce(new ApiError('network', 'offline'));
    await expect(createConversationsAdapter(store).upload()).rejects.toBeInstanceOf(ApiError);
  });

  it('pushes a new chat: create, then only the messages the server lacks, with stable ids', async () => {
    const store = memStore([conv(1, { messages: [{ role: 'user', text: 'q', synced: true }, { role: 'zuri', text: 'a', synced: true }, { role: 'user', text: 'local' }, { role: 'zuri', text: 'made on the phone' }] })]);
    api.mockImplementation(async (path, o) => (o?.method === 'POST' && path === '/conversations' ? { id: 'srv1', title: 'Chat 1', saved: false, updated_at: 't1' } : { messages: [] }));
    await createConversationsAdapter(store).push({ key: 'conv:cv_1', args: {} });
    expect(calls().map((c) => `${c.method} ${c.path}`)).toEqual(['POST /conversations', 'POST /conversations/cv_1/messages']);
    expect(calls()[1].body.messages).toEqual([
      { role: 'user', text: 'local', client_message_id: 'cv_1:2' },
      { role: 'assistant', text: 'made on the phone', client_message_id: 'cv_1:3' },
    ]);
    expect(store.value[0].serverId).toBe('srv1');
    expect(store.value[0].messages.every((m) => m.synced)).toBe(true);
  });

  it('deletes on the server a chat gone from the phone (a 404 is fine)', async () => {
    const store = memStore<Conversation[]>([]);
    api.mockRejectedValue(new ApiError('server', 'gone', { status: 404 }));
    await createConversationsAdapter(store).push({ key: 'conv:cv_9', args: {} });
    expect(calls()).toEqual([expect.objectContaining({ path: '/conversations/cv_9', method: 'DELETE' })]);
  });

  it('a rename that conflicts takes the server copy', async () => {
    const store = memStore([conv(1, { serverId: 's1', serverUpdatedAt: 't0', title: 'Mine', messages: [] })]);
    api.mockRejectedValue(
      new ApiError('server', 'conflict', { status: 409, code: 'CONVERSATION_CONFLICT', body: { detail: { current: { id: 's1', title: 'Theirs', saved: true, updated_at: 't2' } } } })
    );
    await createConversationsAdapter(store).push({ key: 'conv:cv_1', args: { meta: true } });
    expect(calls()[0].body).toEqual({ title: 'Mine', saved: false, base_updated_at: 't0' });
    expect(store.value[0]).toEqual(expect.objectContaining({ title: 'Theirs', saved: true, serverUpdatedAt: 't2' }));
  });

  it('catches up: new chats with their messages, deletions, and local edits kept', async () => {
    const store = memStore([conv(1, { serverId: 's1' }), conv(2, { serverId: 's2' }), conv(3)]);
    api.mockImplementation(async (path, o) => {
      if (path === '/conversations') {
        expect(o.query.updated_since).toBe('2026-12-03T10:00:00Z');
        return {
          conversations: [
            { id: 's1', client_id: 'cv_1', title: 'gone', deleted_at: '2026-12-03T10:05:00Z', created_at: 'x', updated_at: '2026-12-03T10:05:00Z', saved: false },
            { id: 's3', client_id: 'cv_3', title: 'edited elsewhere', created_at: 'x', updated_at: '2026-12-03T10:06:00Z', saved: true, message_count: 9 },
            { id: 'w1', client_id: null, title: 'From the web', created_at: 'x', updated_at: '2026-12-03T10:07:00Z', last_message_at: '2026-12-03T10:07:00Z', saved: false, message_count: 2 },
          ],
          next_cursor: null,
        };
      }
      expect(path).toBe('/conversations/w1');
      return { id: 'w1', messages: [{ role: 'user', text: 'hi' }, { role: 'assistant', text: 'hello' }] };
    });
    const next = await createConversationsAdapter(store).catchUp('2026-12-03T10:00:00Z', { pending: new Set(['conv:cv_3']), meta: {} });
    expect(next).toBe('2026-12-03T10:07:00Z');
    const ids = store.value.map((c) => c.id);
    expect(ids).not.toContain('cv_1'); // deleted elsewhere
    expect(store.value.find((c) => c.id === 'cv_3')!.title).toBe('Chat 3'); // local edit waiting: kept
    const web = store.value.find((c) => c.id === 'w1')!;
    expect(web.messages).toEqual([
      { role: 'user', text: 'hi', synced: true },
      { role: 'zuri', text: 'hello', synced: true },
    ]);
  });
});

const item = (id: string, extra: Partial<Assessment> = {}): Assessment => ({
  id,
  kind: 'assignment',
  courseId: 'c_local',
  courseCode: 'CSC 301',
  title: `Item ${id}`,
  dueAt: '2026-12-20T09:00:00Z',
  status: 'todo',
  steps: [{ id: 's0', text: 'Read', done: false }],
  createdAt: '2026-12-01T00:00:00Z',
  ...extra,
});
const courses: CourseResolver = {
  toServer: (id) => (id === 'c_local' ? 'csc301_srv' : undefined),
  toLocal: (srv) => (srv === 'csc301_srv' ? 'c_local' : undefined),
};

describe('planner', () => {
  it('uploads in batches of 100, skipping the old made-up a_seed items', async () => {
    const list = [item('a_seed1'), ...Array.from({ length: 150 }, (_, i) => item(`a_${i}`))];
    const store = memStore<PlannerData>({ assessments: list });
    api.mockImplementation(async (_p, o) => ({ items: o.body.assessments.map((a: any) => ({ client_id: a.id, id: `as_${a.id}`, status: 'created' })) }));
    await createPlannerAdapter(store, () => courses).upload();
    expect(calls().map((c) => [c.path, c.body.assessments.length])).toEqual([
      ['/academic/assessments/import', 100],
      ['/academic/assessments/import', 50],
    ]);
    expect(calls()[0].body.assessments.some((a: any) => a.id.startsWith('a_seed'))).toBe(false);
    expect(calls()[0].body.assessments[0].courseId).toBe('csc301_srv'); // the server course id when there is one
    expect(store.value.assessments.find((a) => a.id === 'a_0')!.serverId).toBe('as_a_0');
  });

  it('catches up with server_time as the next cursor and maps courses back', async () => {
    const store = memStore<PlannerData>({ assessments: [item('a_1'), item('a_2')] });
    api.mockResolvedValue({
      assessments: [
        { id: 'as_1', client_id: 'a_1', deleted_at: 't3', kind: 'test', title: 'x', due_at: 'd', status: 'todo', steps: [], created_at: 'c', updated_at: 't3', course_id: null, course_code: null },
        { id: 'as_9', client_id: null, kind: 'exam', title: 'Finals', due_at: '2027-01-10T08:00:00Z', status: 'todo', steps: [], created_at: 'c', updated_at: 't4', course_id: 'csc301_srv', course_code: 'CSC 301', exam_id: 'ex_1' },
      ],
      truncated: false,
      server_time: 't9',
    });
    const next = await createPlannerAdapter(store, () => courses).catchUp(undefined, { pending: new Set(), meta: {} });
    expect(next).toBe('t9');
    expect(calls()[0].query.updated_since).toBe('1970-01-01T00:00:00Z');
    expect(store.value.assessments.map((a) => a.id)).toEqual(['a_2', 'as_9']);
    expect(store.value.assessments[1]).toEqual(expect.objectContaining({ courseId: 'c_local', examId: 'ex_1', serverId: 'as_9' }));
  });

  it('creates a new item, then sends later edits as PATCH with base_updated_at', async () => {
    const store = memStore<PlannerData>({ assessments: [item('a_1')] });
    api.mockImplementation(async (path, o) => ({ ...item('x'), id: 'as_1', client_id: 'a_1', due_at: 'd', created_at: 'c', updated_at: o.method === 'POST' ? 't1' : 't2', steps: [], kind: 'assignment', status: 'todo', title: 'Item a_1', course_id: 'csc301_srv' }));
    const adapter = createPlannerAdapter(store, () => courses);
    await adapter.push({ key: 'as:a_1', args: { edited: true } });
    expect(calls().map((c) => `${c.method} ${c.path}`)).toEqual(['POST /academic/assessments', 'PATCH /academic/assessments/a_1']);
    expect(calls()[0].body).toEqual(expect.objectContaining({ client_id: 'a_1', course_id: 'csc301_srv', course_code: 'CSC 301' }));
    expect(calls()[1].body.base_updated_at).toBe('t1');
    expect(store.value.assessments[0].serverUpdatedAt).toBe('t2');
  });

  it('a 409 deleted on create removes the item here too', () => {
    const store = memStore<PlannerData>({ assessments: [item('a_1')] });
    createPlannerAdapter(store, () => courses).onConflict!({ key: 'as:a_1' }, new ApiError('server', 'deleted', { status: 409, code: 'deleted' }));
    expect(store.value.assessments).toEqual([]);
  });
});

describe('feed', () => {
  it('uploads the stored {read, hidden} as it is', async () => {
    const s: FeedState = { read: ['welcome'], hidden: { 'next-class:1': '2999-01-01T00:00:00.000Z' } };
    api.mockResolvedValue({ changed: [] });
    await createFeedAdapter(memStore(s), () => new Set()).upload();
    expect(calls()).toEqual([{ path: '/academic/feed/state', method: 'POST', body: { read: ['welcome'], hidden: s.hidden }, query: undefined }]);
  });

  it('sends nothing when there is no state', async () => {
    await createFeedAdapter(memStore<FeedState>({ read: [], hidden: {} }), () => new Set()).upload();
    expect(api).not.toHaveBeenCalled();
  });

  it('pushes the current state of each changed card', async () => {
    api.mockResolvedValue({});
    await createFeedAdapter(memStore<FeedState>({ read: ['a'], hidden: { b: 'T' } }), () => new Set()).push({ key: 'feed:state', args: { ids: ['a', 'b'] } });
    expect(calls()[0].body).toEqual({
      items: [
        { item_id: 'a', read: true, hidden_until: null },
        { item_id: 'b', read: false, hidden_until: 'T' },
      ],
    });
  });

  it('merges server state, keeping cards with local changes waiting', () => {
    const merged = mergeFeedState(
      { read: ['a', 'b'], hidden: { c: 'T1' } },
      [
        { item_id: 'a', read: false, hidden_until: null },
        { item_id: 'c', read: true, hidden_until: null },
        { item_id: 'b', read: false, hidden_until: 'T2' },
      ],
      (id) => id === 'b'
    );
    expect(merged).toEqual({ read: ['b', 'c'], hidden: {} });
  });
});

describe('research', () => {
  const paper = (id: string) => ({ id, title: id, authors: [], citedBy: 0, referencesCount: 0, topics: [] });

  it('uploads papers (with which are saved) first, then projects in batches of 50', async () => {
    const projects = Array.from({ length: 60 }, (_, i) => ({
      id: `rp_${i}`,
      title: `P${i}`,
      question: '',
      keywords: [],
      sourceIds: ['W1'],
      evidence: [{ id: `ev_${i}`, paperId: 'W1', quote: 'q', stance: 'supports' as const, createdAt: 'c' }],
      notes: [],
      themes: [],
      citationStyle: 'apa' as const,
      createdAt: 'c',
      updatedAt: 'u',
      archived: false,
    }));
    const store = memStore<ResearchState>({ papers: { W1: paper('W1'), W2: paper('W2') }, saved: ['W2'], projects });
    api.mockImplementation(async (_p, o) =>
      o.body.projects ? { projects: { items: o.body.projects.map((p: any) => ({ client_id: p.id, id: `srv_${p.id}`, status: 'created' })) } } : { papers: { cached: 2 } }
    );
    await createResearchAdapter(store).upload();
    const sent = calls().map((c) => Object.keys(c.body).sort().join('+'));
    expect(sent).toEqual(['papers+saved', 'projects', 'projects']);
    expect(calls()[0].body.saved).toEqual(['W2']);
    expect(calls()[1].body.projects).toHaveLength(50);
    expect(store.value.projects[0].serverId).toBe('srv_rp_0');
    expect(store.value.projects[0].evidence[0].synced).toBe(true);
  });

  it('a 404 from the catch-up (not deployed yet) reaches the engine', async () => {
    api.mockRejectedValue(new ApiError('server', 'Not found', { status: 404 }));
    await expect(createResearchAdapter(memStore<ResearchState>({ papers: {}, saved: [], projects: [] })).catchUp(undefined, { pending: new Set(), meta: {} })).rejects.toMatchObject({ status: 404 });
  });

  it('pushes a new note on its project, by the phone ids', async () => {
    const store = memStore<ResearchState>({
      papers: {},
      saved: [],
      projects: [
        { id: 'rp_1', title: 'P', question: '', keywords: [], sourceIds: [], evidence: [], notes: [{ id: 'rn_1', text: 'n', createdAt: 'c', updatedAt: 'u' }], themes: [], citationStyle: 'apa', createdAt: 'c', updatedAt: 'u', archived: false, serverId: 'srv' },
      ],
    });
    api.mockResolvedValue({ id: 'rn_srv', client_id: 'rn_1', text: 'n', created_at: 'c', updated_at: 't1' });
    await createResearchAdapter(store).push({ key: 'rp:rp_1:nt:rn_1', args: {} });
    expect(calls()).toEqual([{ path: '/academic/research/projects/rp_1/notes', method: 'POST', body: { client_id: 'rn_1', text: 'n', paper_id: null }, query: undefined }]);
    expect(store.value.projects[0].notes[0]).toEqual(expect.objectContaining({ synced: true, serverUpdatedAt: 't1' }));
  });
});

describe('progress', () => {
  const ev = (id: string, at: string): ProgressEvent => ({ id, at, type: 'quiz-answer', correct: true, concept: 'Heaps' });

  it('uploads the log in batches of 200', async () => {
    const store = memStore(Array.from({ length: 450 }, (_, i) => ev(`ev_${i}`, `2026-12-01T00:00:00Z`)));
    api.mockResolvedValue({ created: 1 });
    await createProgressAdapter(store).upload();
    expect(calls().map((c) => [c.path, c.body.events.length])).toEqual([
      ['/academic/progress/events', 200],
      ['/academic/progress/events', 200],
      ['/academic/progress/events', 50],
    ]);
  });

  it('a newer reset_at clears the local log up to the clear, and new events merge in', async () => {
    const store = memStore([ev('ev_old', '2026-12-01T00:00:00Z'), ev('ev_new', '2026-12-03T12:00:00Z')]);
    api.mockResolvedValue({
      events: [{ id: 'pe_1', client_id: 'ev_web', type: 'flashcard', at: '2026-12-03T13:00:00Z', correct: false }],
      next_cursor: null,
      reset_at: '2026-12-02T00:00:00Z',
      server_time: 't9',
    });
    const meta: Record<string, any> = {};
    const next = await createProgressAdapter(store).catchUp('t0', { pending: new Set(), meta });
    expect(next).toBe('t9');
    expect(meta.resetAt).toBe('2026-12-02T00:00:00Z');
    expect(store.value.map((e) => e.id)).toEqual(['ev_new', 'ev_web']);
  });

  it('an older or same reset_at changes nothing', async () => {
    const store = memStore([ev('ev_old', '2026-12-01T00:00:00Z')]);
    api.mockResolvedValue({ events: [], next_cursor: null, reset_at: '2026-11-01T00:00:00Z', server_time: 't9' });
    await createProgressAdapter(store).catchUp('t0', { pending: new Set(), meta: { resetAt: '2026-11-01T00:00:00Z' } });
    expect(store.value).toHaveLength(1);
  });

  it('op=reset from another device clears the local log', () => {
    const store = memStore([ev('ev_1', '2026-12-01T00:00:00Z')]);
    const meta: Record<string, any> = {};
    createProgressAdapter(store).onEvent!({ op: 'reset', ids: ['all'], device_id: 'web', at: '2026-12-03T00:00:00Z' }, meta);
    expect(store.value).toEqual([]);
    expect(meta.resetAt).toBe('2026-12-03T00:00:00Z');
  });

  it('a clear goes up as DELETE', async () => {
    api.mockResolvedValue({ cleared: true });
    await createProgressAdapter(memStore<ProgressEvent[]>([])).push({ key: 'progress:clear' });
    expect(calls()[0]).toEqual(expect.objectContaining({ path: '/academic/progress/events', method: 'DELETE' }));
  });
});
