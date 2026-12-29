/**
 * A small Zuri for tests: accounts, courses, classes, files and deadlines, answering the same calls as the
 * real gateway. It can go away, be down, or do the work and lose the answer on the way back.
 */
type Row = Record<string, any>;
export interface Account {
  courses: Row[];
  slots: Row[];
  files: Row[];
  deadlines: Row[];
}
const nobody = (): Account => ({ courses: [], slots: [], files: [], deadlines: [] });

export class FakeZuri {
  accounts: Record<string, Account> = {};
  /** how the next calls go */
  link: 'good' | 'gone' | 'down' | 'loses-answers' = 'good';
  flags: Row = { onboarding_v1: true };
  /** what Zuri's AI says instead of an answer, e.g. when today's allowance is used up */
  aiSays: [number, unknown] | null = null;
  private refresh = new Map<string, { user: string; next?: string }>();
  private access = new Map<string, { user: string; until: number }>();
  private seen = new Map<string, Row>();
  private n = 0;
  private id = (p: string) => `${p}_${++this.n}`;

  account(user: string) {
    return (this.accounts[user] ??= nobody());
  }
  tokens(user: string) {
    const refresh_token = this.id('r');
    const access_token = this.id('a');
    const until = Date.now() + 15 * 60_000;
    this.refresh.set(refresh_token, { user });
    this.access.set(access_token, { user, until });
    return { access_token, refresh_token, expires_at: new Date(until).toISOString(), user: { id: user, email: `${user}@x.y`, role: 'student', onboarded_at: '2026-01-01' } };
  }
  /** Signed out everywhere, e.g. the password was changed. */
  endSignIns(user: string) {
    [this.refresh, this.access].forEach((m) => [...m].forEach(([k, v]) => v.user === user && m.delete(k)));
  }

  fetch = async (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
    await new Promise((r) => setTimeout(r, 40));
    if (this.link === 'gone') throw new TypeError('Network request failed');
    if (this.link === 'down') return this.answer(503, { message: 'down' });
    const [status, body] = this.handle(init.method ?? 'GET', url.replace(/^.*\/api\/v1/, ''), init);
    await new Promise((r) => setTimeout(r, 40));
    if (this.link !== 'good') throw new TypeError('Network request failed');
    return this.answer(status, body);
  };
  upload = async (url: string, bytes: string) => {
    await new Promise((r) => setTimeout(r, 200));
    if (this.link === 'gone' || this.link === 'down') throw new Error('upload failed');
    for (const a of Object.values(this.accounts)) for (const f of a.files) if (url.endsWith(f.id)) f.bytes = bytes;
    if (this.link !== 'good') throw new Error('upload failed');
    return { status: 200 };
  };
  private answer(status: number, body: unknown) {
    return { ok: status < 300, status, headers: { get: () => null }, text: async () => (body === undefined ? '' : JSON.stringify(body)) };
  }

  private handle(method: string, full: string, init: { headers?: Record<string, string>; body?: string }): [number, unknown] {
    const path = full.split('?')[0];
    const body: Row = init.body ? JSON.parse(init.body) : {};
    if (path === '/auth/refresh') {
      const t = this.refresh.get(body.refresh_token);
      if (!t) return [401, {}];
      return [200, { data: this.tokens(t.user) }];
    }
    const token = this.access.get((init.headers?.Authorization ?? '').replace('Bearer ', ''));
    if (!token || token.until < Date.now()) return [401, {}];
    const mine = this.account(token.user);
    // The same create sent again gives the same answer.
    const key = init.headers?.['Idempotency-Key'];
    const once = (make: () => Row): [number, unknown] => {
      if (key && this.seen.has(token.user + key)) return [200, this.seen.get(token.user + key)];
      const row = make();
      if (key) this.seen.set(token.user + key, row);
      return [201, row];
    };
    const m = (re: RegExp) => re.exec(path);
    let x: RegExpExecArray | null;

    if (path === '/academic/feature-flags') return [200, this.flags];
    if (path === '/users/me') return [200, { data: { id: token.user } }];
    if (path === '/academic/courses/enroll') {
      if (!/^(CSC|MTH)/.test(body.course_id)) return [404, { message: 'not in the catalogue' }];
      const id = `cat-${body.course_id}`;
      let c = mine.courses.find((r) => r.id === id);
      if (!c) mine.courses.push((c = { id, code: body.course_id, title: body.course_id, credit_units: 3, visibility: 'catalogue' }));
      return [200, c];
    }
    if (path === '/academic/courses' && method === 'GET') return [200, mine.courses];
    if (path === '/academic/courses') {
      if (body.code.startsWith('BAD')) return [422, { message: 'refused' }];
      const has = mine.courses.find((c) => c.code === body.code);
      if (has && has.client_id !== body.client_id) return [409, { detail: { code: 'duplicate_personal_course', existing_course_id: has.id } }];
      return once(() => {
        const c = { id: this.id('crs'), code: body.code, title: body.title, credit_units: 3, visibility: 'private', client_id: body.client_id };
        mine.courses.push(c);
        return c;
      });
    }
    if ((x = m(/^\/academic\/courses\/(.+)$/))) {
      const c = mine.courses.find((r) => r.id === decodeURIComponent(x![1]));
      if (!c) return [404, {}];
      if (method === 'DELETE') {
        mine.courses = mine.courses.filter((r) => r !== c);
        mine.slots = mine.slots.filter((s) => s.course_id !== c.id);
        return [204, undefined];
      }
      return [200, c];
    }
    if (path === '/courses') return method === 'GET' ? [200, { data: [] }] : [422, {}];
    if (path === '/academic/timetable') return [200, mine.slots];
    if (path === '/academic/timetable/slots') {
      const course = mine.courses.find((c) => c.id === body.course_id);
      if (!course) return [404, {}];
      return once(() => {
        const s = { id: this.id('slot'), ...body, course_code: course.code };
        mine.slots.push(s);
        return s;
      });
    }
    if ((x = m(/^\/academic\/timetable\/slots\/(.+)$/))) {
      if (!mine.slots.some((s) => s.id === x![1])) return [404, {}];
      mine.slots = mine.slots.filter((s) => s.id !== x![1]);
      return [204, undefined];
    }
    if (path === '/materials' && method === 'GET') return [200, { data: mine.files }];
    if (path === '/materials') {
      const f = { id: this.id('file'), title: body.title, mime_type: body.mime_type, processing_status: 'pending', created_at: new Date().toISOString() };
      mine.files.push(f);
      return [201, { data: f }];
    }
    if ((x = m(/^\/materials\/([^/]+)(\/presign)?$/))) {
      const f = mine.files.find((r) => r.id === x![1]);
      if (!f) return [404, {}];
      if (x[2]) return [200, { data: { url: `https://put/${f.id}` } }];
      if (method === 'DELETE') {
        mine.files = mine.files.filter((r) => r !== f);
        return [204, undefined];
      }
      if (f.processing_status === 'processing' && Date.now() > f.readyAt) f.processing_status = 'completed';
      return [200, { data: { ...f, bytes: undefined } }];
    }
    if (path === '/webhooks/material-uploaded') {
      const f = mine.files.find((r) => r.id === body.material_id);
      if (!f) return [404, {}];
      if (f.bytes === undefined) return [409, {}];
      Object.assign(f, { processing_status: 'processing', readyAt: Date.now() + 3000 });
      return [200, {}];
    }
    if (path === '/ai/execute') {
      if (this.aiSays) return this.aiSays;
      const result = {
        'reading.analyse': { summary: 'Short.', key_takeaways: ['One.'], vocab_terms: [] },
        'study.quiz.generate': { questions: [{ question: 'Q', options: { A: 'a', B: 'b' }, correct_answer: 'A' }] },
        'study.flashcards.generate': { flashcards: [{ front: 'f', back: 'b' }] },
      }[body.operation as string];
      return [200, { status: 'COMPLETED', result }];
    }
    if (path === '/academic/assessments' && method === 'GET') return [200, { assessments: mine.deadlines }];
    if (path === '/academic/assessments/import') {
      const items = body.assessments.map((a: Row) => ({ client_id: a.id, id: this.deadline(mine, { ...a, client_id: a.id, due_at: a.dueAt }).id, status: 'created' }));
      return [200, { items }];
    }
    if (path === '/academic/assessments') return [201, this.deadline(mine, body)];
    if ((x = m(/^\/academic\/assessments\/(.+)$/))) {
      const d = mine.deadlines.find((r) => (r.client_id === x![1] || r.id === x![1]) && !r.deleted_at);
      if (!d) return [404, {}];
      if (method === 'DELETE') Object.assign(d, { deleted_at: new Date().toISOString() });
      else Object.assign(d, body, { updated_at: new Date().toISOString() });
      return [200, d];
    }
    return [404, {}];
  }
  private deadline(mine: Account, body: Row) {
    let d = mine.deadlines.find((r) => r.client_id === body.client_id);
    if (!d) {
      const now = new Date().toISOString();
      d = { status: 'todo', steps: [], ...body, id: this.id('due'), created_at: now, updated_at: now, base_updated_at: undefined };
      mine.deadlines.push(d);
    }
    return d;
  }
}
