import { apiRequest } from '@/services/api-client';
import type { Evidence, Paper, ResearchNote, ResearchProject } from '@/types/research';
import { AreaSync, isNotFound, uploadInBatches, type AreaAdapter, type SyncOp } from './engine';
import { body, conflictCurrent, enc, EPOCH, field, isDeletedElsewhere, newer, type Store } from './common';

/**
 * Research on the server (`/academic/research/*`): saved papers, the paper
 * cache, projects with their sources, evidence and notes. Paper search stays
 * on the phone (OpenAlex). Docs: backend `docs/integration/RESEARCH_PROGRESS_API.md`
 * (branch claude/friendly-haslett-fb6610; not deployed yet: until it is, the
 * catch-up answers 404 and the phone stays local-only, keeping its writes).
 *
 * Paths take the phone's own ids (the server matches client_id), so outbox
 * keys are:
 *   `rp:<project>`                 args { edited? }  create / PATCH / DELETE
 *   `rp:<project>:src:<paper>`     add or drop a source (whichever the phone has now)
 *   `rp:<project>:ev:<evidence>`   args { edited? }
 *   `rp:<project>:nt:<note>`       args { edited? }
 *   `paper:<paper>`                cache + saved flag (PUT), or un-save
 */

export const researchSync = new AreaSync('research');
researchSync.listen();

export interface ResearchState {
  papers: Record<string, Paper>;
  saved: string[];
  projects: ResearchProject[];
}

export const projectKey = (id: string) => `rp:${id}`;
export const sourceKey = (pid: string, paperId: string) => `rp:${pid}:src:${paperId}`;
export const evidenceKey = (pid: string, id: string) => `rp:${pid}:ev:${id}`;
export const noteKey = (pid: string, id: string) => `rp:${pid}:nt:${id}`;
export const paperKey = (id: string) => `paper:${id}`;

interface ServerEvidence {
  id: string;
  client_id: string | null;
  paper_id: string;
  quote: string;
  stance: Evidence['stance'];
  theme?: string | null;
  note?: string | null;
  created_at: string;
  updated_at?: string;
  deleted_at?: string | null;
}

interface ServerNote {
  id: string;
  client_id: string | null;
  text: string;
  paper_id?: string | null;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

interface ServerProject {
  id: string;
  client_id: string | null;
  title: string;
  question?: string | null;
  course_id?: string | null;
  keywords?: string[];
  source_ids?: string[];
  themes?: string[];
  citation_style?: ResearchProject['citationStyle'];
  archived?: boolean;
  evidence?: ServerEvidence[];
  notes?: ServerNote[];
  papers?: Record<string, Paper>;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

interface ServerPaper {
  paper_id: string;
  paper: Paper;
  saved: boolean;
}

export function fromServerProject(row: ServerProject, prev?: ResearchProject): ResearchProject {
  return {
    id: row.client_id ?? row.id,
    title: row.title,
    question: row.question ?? '',
    ...(row.course_id ? { courseId: row.course_id } : {}),
    keywords: row.keywords ?? [],
    sourceIds: row.source_ids ?? [],
    evidence: (row.evidence ?? [])
      .filter((e) => !e.deleted_at)
      .map((e) => ({
        id: e.client_id ?? e.id,
        paperId: e.paper_id,
        quote: e.quote,
        stance: e.stance,
        ...(e.theme ? { theme: e.theme } : {}),
        ...(e.note ? { note: e.note } : {}),
        createdAt: e.created_at,
        serverUpdatedAt: e.updated_at,
        synced: true,
      })),
    notes: (row.notes ?? [])
      .filter((n) => !n.deleted_at)
      .map((n) => ({
        id: n.client_id ?? n.id,
        text: n.text,
        ...(n.paper_id ? { paperId: n.paper_id } : {}),
        createdAt: n.created_at,
        updatedAt: n.updated_at,
        serverUpdatedAt: n.updated_at,
        synced: true,
      })),
    themes: row.themes ?? [],
    citationStyle: row.citation_style ?? prev?.citationStyle ?? 'apa',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archived: !!row.archived,
    serverId: row.id,
    serverUpdatedAt: row.updated_at,
  };
}

/** The phone's stored shapes for the import, without sync bookkeeping. */
const projectForImport = ({ serverId: _a, serverUpdatedAt: _b, ...p }: ResearchProject) => ({
  ...p,
  evidence: p.evidence.map(({ serverUpdatedAt: _c, synced: _d, ...e }) => e),
  notes: p.notes.map(({ serverUpdatedAt: _c, synced: _d, ...n }) => n),
});

const projectFields = (p: ResearchProject) => ({
  title: p.title,
  question: p.question,
  course_id: p.courseId ?? null,
  keywords: p.keywords,
  themes: p.themes,
  citation_style: p.citationStyle,
  archived: p.archived,
});

const evidenceFields = (e: Evidence) => ({ paper_id: e.paperId, quote: e.quote, stance: e.stance, theme: e.theme ?? null, note: e.note ?? null });
const noteFields = (n: ResearchNote) => ({ text: n.text, paper_id: n.paperId ?? null });

async function deleteIgnoringMissing(path: string) {
  try {
    await apiRequest(path, { method: 'DELETE' });
  } catch (e) {
    if (!isNotFound(e)) throw e;
  }
}

export function createResearchAdapter(store: Store<ResearchState>): AreaAdapter {
  const project = (id: string) => store.get().projects.find((p) => p.id === id);
  const setProject = (id: string, f: (p: ResearchProject) => ResearchProject) =>
    store.set((s) => ({ ...s, projects: s.projects.map((p) => (p.id === id ? f(p) : p)) }));
  const applyProject = (id: string, row: ServerProject | undefined) => {
    if (!row?.id) return;
    store.set((s) => ({
      ...s,
      papers: { ...s.papers, ...(row.papers ?? {}) },
      projects: s.projects.map((p) => (p.id === id ? fromServerProject(row, p) : p)),
    }));
  };
  const removeProject = (id: string) => store.set((s) => ({ ...s, projects: s.projects.filter((p) => p.id !== id) }));

  /** POST if the server doesn't have it, then PATCH if edited since; DELETE if gone. */
  async function pushChild<T extends { id: string; synced?: boolean; serverUpdatedAt?: string }>(
    pid: string,
    kind: 'evidence' | 'notes',
    item: T | undefined,
    id: string,
    fields: (x: T) => Record<string, unknown>,
    edited: boolean,
    save: (row: any) => void
  ) {
    const base = `/academic/research/projects/${enc(pid)}/${kind}`;
    if (!item) return deleteIgnoringMissing(`${base}/${enc(id)}`);
    if (!item.synced) {
      save(body(await apiRequest(base, { method: 'POST', body: { client_id: item.id, ...fields(item) } })));
      if (!edited) return;
    }
    try {
      save(
        body(
          await apiRequest(`${base}/${enc(id)}`, {
            method: 'PATCH',
            body: { ...fields(item), ...(item.serverUpdatedAt ? { base_updated_at: item.serverUpdatedAt } : {}) },
          })
        )
      );
    } catch (e) {
      if (isNotFound(e)) return save(body(await apiRequest(base, { method: 'POST', body: { client_id: item.id, ...fields(item) } })));
      throw e;
    }
  }

  return {
    async catchUp(cursor, { pending }) {
      const since = cursor ?? EPOCH;
      const getAll = async <T>(path: string, key: string) => {
        const rows: T[] = [];
        let from = since;
        let serverTime: string | undefined;
        for (let page = 0; page < 20; page++) {
          const res = await apiRequest(path, { query: { updated_since: from } });
          const got = field<T[]>(res, key) ?? [];
          rows.push(...got);
          serverTime = field<string>(res, 'server_time') ?? serverTime;
          if (!field<boolean>(res, 'truncated') || !got.length) break;
          from = got.reduce<string>((m, r: any) => newer(m, r.updated_at) ?? m, from);
          serverTime = undefined;
        }
        return { rows, serverTime: serverTime ?? rows.reduce<string | undefined>((m, r: any) => newer(m, r.updated_at), cursor) };
      };
      const projects = await getAll<ServerProject>('/academic/research/projects', 'projects');
      const papers = await getAll<ServerPaper>('/academic/research/papers', 'papers');

      const busy = (pid: string) => [...pending].some((k) => k === projectKey(pid) || k.startsWith(`${projectKey(pid)}:`));
      if (projects.rows.length || papers.rows.length) {
        store.set((s) => {
          const nextPapers = { ...s.papers };
          const saved = new Set(s.saved);
          for (const r of papers.rows) {
            if (pending.has(paperKey(r.paper_id))) continue;
            if (r.paper) nextPapers[r.paper_id] = r.paper;
            if (r.saved) saved.add(r.paper_id);
            else saved.delete(r.paper_id);
          }
          const map = new Map(s.projects.map((p) => [p.id, p]));
          for (const r of projects.rows) {
            const id = r.client_id ?? r.id;
            if (busy(id)) continue; // local edits win; they're on their way
            if (r.deleted_at) map.delete(id);
            else {
              Object.assign(nextPapers, r.papers ?? {});
              map.set(id, fromServerProject(r, map.get(id)));
            }
          }
          const projectsOut = [...map.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          return { papers: nextPapers, saved: [...s.saved.filter((x) => saved.has(x)), ...[...saved].filter((x) => !s.saved.includes(x))], projects: projectsOut };
        });
      }
      // The earlier of the two, so neither list misses a change.
      if (!projects.serverTime) return papers.serverTime;
      if (!papers.serverTime) return projects.serverTime;
      return Date.parse(projects.serverTime) < Date.parse(papers.serverTime) ? projects.serverTime : papers.serverTime;
    },

    async upload() {
      const s = store.get();
      const entries = Object.entries(s.papers);
      // Papers (and which are saved) first, then projects that cite them.
      await uploadInBatches(entries, 500, async (batch) => {
        const ids = new Set(batch.map(([id]) => id));
        await apiRequest('/academic/research/import', {
          method: 'POST',
          body: { papers: Object.fromEntries(batch), saved: s.saved.filter((id) => ids.has(id)) },
          timeoutMs: 60_000,
        });
      });
      // Saved ids whose paper isn't cached (shouldn't happen) still go up.
      const orphans = s.saved.filter((id) => !s.papers[id]);
      if (orphans.length) await apiRequest('/academic/research/import', { method: 'POST', body: { saved: orphans } });

      await uploadInBatches(s.projects, 50, async (batch) => {
        const res = await apiRequest('/academic/research/import', {
          method: 'POST',
          body: { projects: batch.map(projectForImport) },
          timeoutMs: 60_000,
        });
        const items = field<{ client_id: string; id: string; status: string }[]>(field(res, 'projects'), 'items') ?? [];
        const byId = new Map(items.map((i) => [i.client_id, i]));
        store.set((cur) => ({
          ...cur,
          projects: cur.projects
            .filter((p) => byId.get(p.id)?.status !== 'deleted')
            .map((p) => {
              const r = byId.get(p.id);
              if (!r || !r.id || r.status === 'rejected') return p;
              const sent = batch.find((b) => b.id === p.id);
              const sentEv = new Set(sent?.evidence.map((e) => e.id));
              const sentNt = new Set(sent?.notes.map((n) => n.id));
              return {
                ...p,
                serverId: r.id,
                evidence: p.evidence.map((e) => (sentEv.has(e.id) ? { ...e, synced: true } : e)),
                notes: p.notes.map((n) => (sentNt.has(n.id) ? { ...n, synced: true } : n)),
              };
            }),
        }));
        items
          .filter((i) => i.status === 'rejected')
          .forEach((i) => console.warn('[phase3:research] the server refused a project', i.client_id, (i as any).error));
      });
    },

    async push(op: SyncOp) {
      const edited = !!op.args?.edited;
      const s = store.get();

      if (op.key.startsWith('paper:')) {
        const id = op.key.slice('paper:'.length);
        const paper = s.papers[id];
        if (!paper) return deleteIgnoringMissing(`/academic/research/papers/${enc(id)}`);
        await apiRequest(`/academic/research/papers/${enc(id)}`, { method: 'PUT', body: { paper, saved: s.saved.includes(id) } });
        return;
      }

      const [, pid, kind, childId] = /^rp:([^:]+)(?::(src|ev|nt):(.+))?$/.exec(op.key) ?? [];
      if (!pid) return;
      const p = project(pid);
      const base = `/academic/research/projects/${enc(pid)}`;

      if (!kind) {
        if (!p) return deleteIgnoringMissing(base);
        const create = async () =>
          body<ServerProject>(await apiRequest('/academic/research/projects', { method: 'POST', body: { client_id: p.id, ...projectFields(p) } }));
        if (!p.serverId) {
          const row = await create();
          if (row?.id) setProject(pid, (x) => ({ ...x, serverId: row.id, serverUpdatedAt: row.updated_at }));
          if (!edited) return;
        }
        const cur = project(pid);
        if (!cur) return;
        try {
          const row = body<ServerProject>(
            await apiRequest(base, {
              method: 'PATCH',
              body: { ...projectFields(cur), ...(cur.serverUpdatedAt ? { base_updated_at: cur.serverUpdatedAt } : {}) },
            })
          );
          if (row?.id) setProject(pid, (x) => ({ ...x, serverId: row.id, serverUpdatedAt: row.updated_at }));
        } catch (e) {
          if (!isNotFound(e)) throw e;
          const row = await create();
          if (row?.id) setProject(pid, (x) => ({ ...x, serverId: row.id, serverUpdatedAt: row.updated_at }));
        }
        return;
      }

      if (!p) return; // the project is gone; its own delete takes the rest with it
      if (kind === 'src') {
        if (p.sourceIds.includes(childId)) {
          const paper = s.papers[childId];
          if (paper) await apiRequest(`${base}/sources`, { method: 'POST', body: { paper } });
        } else {
          await deleteIgnoringMissing(`${base}/sources/${enc(childId)}`);
        }
        return;
      }
      if (kind === 'ev') {
        await pushChild(pid, 'evidence', p.evidence.find((e) => e.id === childId), childId, evidenceFields, edited, (row: ServerEvidence) => {
          if (!row?.id) return;
          setProject(pid, (x) => ({
            ...x,
            evidence: x.evidence.map((e) => (e.id === childId ? { ...e, synced: true, serverUpdatedAt: row.updated_at } : e)),
          }));
        });
        return;
      }
      await pushChild(pid, 'notes', p.notes.find((n) => n.id === childId), childId, noteFields, edited, (row: ServerNote) => {
        if (!row?.id) return;
        setProject(pid, (x) => ({ ...x, notes: x.notes.map((n) => (n.id === childId ? { ...n, synced: true, serverUpdatedAt: row.updated_at } : n)) }));
      });
    },

    onConflict(op, err) {
      const [, pid, kind] = /^rp:([^:]+)(?::(src|ev|nt):(.+))?$/.exec(op.key) ?? [];
      if (!pid) return;
      if (!kind && isDeletedElsewhere(err)) return removeProject(pid);
      const current = conflictCurrent(err);
      if (!kind) return applyProject(pid, current);
      // A child changed elsewhere: refetch the whole project (cheap, and carries every child).
      apiRequest(`/academic/research/projects/${enc(pid)}`)
        .then((res) => applyProject(pid, body(res)))
        .catch(() => {});
    },
  };
}
