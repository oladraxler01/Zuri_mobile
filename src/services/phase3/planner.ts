import { apiRequest } from '@/services/api-client';
import type { Assessment } from '@/types/planner';
import { AreaSync, isNotFound, uploadInBatches, type AreaAdapter, type SyncOp } from './engine';
import { body, conflictCurrent, enc, EPOCH, field, isDeletedElsewhere, newer, type Store } from './common';

/**
 * Planner items (assignments, tests, exams, projects) on the server
 * (`/academic/assessments`). Docs: backend `docs/integration/PLANNER_FEED_API.md`.
 *
 * Outbox keys: `as:<phone id>`, args `{ edited?: true }`. Pushing a key sends
 * the item's current state: POST if the server doesn't have it yet (idempotent
 * by client_id), PATCH with base_updated_at if it was edited, DELETE if it's
 * gone from the phone. Step ticks go up as a PATCH of the whole `steps` list
 * (the server recomputes the status), rather than the toggle route: a toggle
 * replayed after an offline create would flip the step back.
 */

export const plannerSync = new AreaSync('planner');
plannerSync.listen();

export const assessmentKey = (id: string) => `as:${id}`;

export interface PlannerData {
  assessments: Assessment[];
}

interface ServerAssessment {
  id: string;
  client_id: string | null;
  kind: Assessment['kind'];
  course_id: string | null;
  course_ref?: string | null;
  course_code: string | null;
  title: string;
  due_at: string;
  venue?: string | null;
  notes?: string | null;
  weight?: number | null;
  status: Assessment['status'];
  steps: Assessment['steps'];
  exam_id?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

/** Map between the phone's course ids and the server's (academic) course ids. */
export interface CourseResolver {
  /** the id to send as course_id (the server course id when the course has one) */
  toServer(localCourseId: string): string | undefined;
  /** the phone's course id for an item from the server */
  toLocal(serverCourseId: string | null | undefined, courseRef: string | null | undefined): string | undefined;
}

export const isSeed = (a: Pick<Assessment, 'id'>) => a.id.startsWith('a_seed');

function toServerBody(a: Assessment, courses: CourseResolver) {
  return {
    client_id: a.id,
    kind: a.kind,
    title: a.title,
    due_at: a.dueAt,
    course_id: (a.courseId && courses.toServer(a.courseId)) || a.courseId || undefined,
    course_code: a.courseCode || undefined,
    venue: a.venue ?? null,
    notes: a.notes ?? null,
    weight: a.weight ?? null,
    steps: a.steps,
  };
}

/** The phone's Assessment shape for the import, without sync bookkeeping. */
function toImportShape(a: Assessment, courses: CourseResolver) {
  const { serverId: _s, serverUpdatedAt: _u, examId: _e, ...rest } = a;
  return { ...rest, courseId: (a.courseId && courses.toServer(a.courseId)) || a.courseId };
}

export function fromServerAssessment(row: ServerAssessment, prev: Assessment | undefined, courses: CourseResolver): Assessment {
  return {
    id: row.client_id ?? row.id,
    kind: row.kind,
    courseId: prev?.courseId ?? courses.toLocal(row.course_id, row.course_ref) ?? row.course_ref ?? row.course_id ?? '',
    courseCode: row.course_code ?? prev?.courseCode ?? '',
    title: row.title,
    dueAt: row.due_at,
    ...(row.venue ? { venue: row.venue } : {}),
    ...(row.notes ? { notes: row.notes } : {}),
    ...(typeof row.weight === 'number' ? { weight: row.weight } : {}),
    status: row.status,
    steps: Array.isArray(row.steps) ? row.steps : [],
    createdAt: row.created_at ?? prev?.createdAt,
    serverId: row.id,
    serverUpdatedAt: row.updated_at,
    ...(row.exam_id ? { examId: row.exam_id } : {}),
  };
}

export function createPlannerAdapter(store: Store<PlannerData>, courses: () => CourseResolver): AreaAdapter {
  const find = (id: string) => store.get().assessments.find((a) => a.id === id);
  const setItems = (f: (list: Assessment[]) => Assessment[]) => store.set((d) => ({ ...d, assessments: f(d.assessments) }));
  const applyServer = (id: string, row: ServerAssessment | undefined) => {
    if (!row?.id) return;
    setItems((list) => list.map((a) => (a.id === id ? fromServerAssessment(row, a, courses()) : a)));
  };
  const removeLocal = (id: string) => setItems((list) => list.filter((a) => a.id !== id));

  return {
    async catchUp(cursor, { pending }) {
      let since = cursor ?? EPOCH;
      let serverTime: string | undefined;
      const rows: ServerAssessment[] = [];
      for (let page = 0; page < 20; page++) {
        const res = await apiRequest('/academic/assessments', { query: { updated_since: since } });
        const got = field<ServerAssessment[]>(res, 'assessments') ?? [];
        rows.push(...got);
        serverTime = field<string>(res, 'server_time') ?? serverTime;
        if (!field<boolean>(res, 'truncated') || !got.length) break;
        // More than one page: carry on from the newest change seen.
        since = got.reduce<string | undefined>((m, r) => newer(m, r.updated_at), since) ?? since;
        serverTime = undefined;
      }
      if (rows.length) {
        const c = courses();
        setItems((list) => {
          const map = new Map(list.map((a) => [a.id, a]));
          for (const r of rows) {
            const id = r.client_id ?? r.id;
            if (pending.has(assessmentKey(id))) continue; // local edits win; they're on their way
            if (r.deleted_at) map.delete(id);
            else map.set(id, fromServerAssessment(r, map.get(id), c));
          }
          return [...map.values()];
        });
      }
      return serverTime ?? rows.reduce<string | undefined>((m, r) => newer(m, r.updated_at), cursor);
    },

    async upload() {
      const c = courses();
      const items = store.get().assessments.filter((a) => !isSeed(a));
      await uploadInBatches(items, 100, async (batch) => {
        const res = await apiRequest('/academic/assessments/import', {
          method: 'POST',
          body: { assessments: batch.map((a) => toImportShape(a, c)) },
          timeoutMs: 60_000,
        });
        const results = field<{ client_id: string; id: string; status: string; exam_id?: string }[]>(res, 'items') ?? [];
        const byId = new Map(results.map((r) => [r.client_id, r]));
        setItems((list) =>
          list
            .filter((a) => byId.get(a.id)?.status !== 'deleted') // deleted on another device
            .map((a) => {
              const r = byId.get(a.id);
              if (!r || r.status === 'rejected' || !r.id) return a;
              return { ...a, serverId: r.id, ...(r.exam_id ? { examId: r.exam_id } : {}) };
            })
        );
        results
          .filter((r) => r.status === 'rejected')
          .forEach((r) => console.warn('[phase3:planner] the server refused an item', r.client_id, (r as any).error));
      });
    },

    async push(op: SyncOp) {
      const id = op.key.slice('as:'.length);
      const a = find(id);
      if (!a) {
        try {
          await apiRequest(`/academic/assessments/${enc(id)}`, { method: 'DELETE' });
        } catch (e) {
          if (!isNotFound(e)) throw e;
        }
        return;
      }
      if (isSeed(a)) return;
      const c = courses();
      const create = async () => {
        const row = body<ServerAssessment>(await apiRequest('/academic/assessments', { method: 'POST', body: toServerBody(a, c) }));
        return row;
      };
      if (!a.serverId) {
        const row = await create();
        // POST with a known client_id returns the stored item unchanged: send the edit on top.
        if (!op.args?.edited) return applyServer(id, row);
        if (row?.updated_at) setItems((list) => list.map((x) => (x.id === id ? { ...x, serverId: row.id, serverUpdatedAt: row.updated_at } : x)));
      }
      const cur = find(id);
      if (!cur) return;
      try {
        const row = body<ServerAssessment>(
          await apiRequest(`/academic/assessments/${enc(id)}`, {
            method: 'PATCH',
            body: { ...toServerBody(cur, c), ...(cur.serverUpdatedAt ? { base_updated_at: cur.serverUpdatedAt } : {}) },
          })
        );
        applyServer(id, row);
      } catch (e) {
        if (isNotFound(e)) return applyServer(id, await create()); // the server lost it: make it again
        throw e;
      }
    },

    onConflict(op, err) {
      const id = op.key.slice('as:'.length);
      if (isDeletedElsewhere(err)) removeLocal(id);
      else applyServer(id, conflictCurrent(err)); // changed on another device: take the server's copy
    },
  };
}
