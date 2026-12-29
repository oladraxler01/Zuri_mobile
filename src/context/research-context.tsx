import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { Evidence, Paper, ResearchNote, ResearchProject } from '@/types/research';
import { loadJSON, saveJSON } from '@/utils/storage';
import { onReset } from '@/utils/reset';
import { useNetwork } from '@/context/network-context';
import {
  createResearchAdapter,
  evidenceKey,
  noteKey,
  paperKey,
  projectKey,
  researchSync,
  sourceKey,
  type ResearchState,
} from '@/services/phase3/research';

const KEY = 'lexi.research.v1';

interface ResearchContextType extends ResearchState {
  loaded: boolean;
  cachePaper: (p: Paper) => void;
  isSaved: (id: string) => boolean;
  toggleSaved: (p: Paper) => void;
  createProject: (p: Pick<ResearchProject, 'title' | 'question' | 'courseId' | 'keywords'>) => string;
  updateProject: (id: string, patch: Partial<ResearchProject>) => void;
  deleteProject: (id: string) => void;
  addSource: (projectId: string, p: Paper) => void;
  removeSource: (projectId: string, paperId: string) => void;
  addEvidence: (projectId: string, e: Omit<Evidence, 'id' | 'createdAt'>) => void;
  updateEvidence: (projectId: string, id: string, patch: Partial<Evidence>) => void;
  removeEvidence: (projectId: string, id: string) => void;
  saveNote: (projectId: string, n: { id?: string; text: string; paperId?: string }) => void;
  removeNote: (projectId: string, id: string) => void;
  projectPapers: (projectId: string) => Paper[];
}

const Ctx = createContext<ResearchContextType | undefined>(undefined);
const uid = (p: string) => `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

/**
 * Saved papers and research projects (`papers` caches every paper saved or
 * used, so projects open offline). Saved on the phone, and on the server when
 * signed in and the server has research (services/phase3/research.ts).
 */
export function ResearchProvider({ children }: { children: React.ReactNode }) {
  const [s, setSState] = useState<ResearchState>({ papers: {}, saved: [], projects: [] });
  const [loaded, setLoaded] = useState(false);
  const { isOnline } = useNetwork();
  // Always the latest state, for the sync adapter (which runs outside React).
  const ref = useRef<ResearchState>(s);
  const setS = (next: ResearchState | ((x: ResearchState) => ResearchState)) => {
    ref.current = typeof next === 'function' ? next(ref.current) : next;
    setSState(ref.current);
  };
  const queue = (key: string, edited = false) => researchSync.enqueue({ key, args: edited ? { edited: true } : {} });

  // "Delete all my data" empties this store.
  useEffect(() => onReset(() => setS({ papers: {}, saved: [], projects: [] })), []);

  useEffect(() => {
    loadJSON<ResearchState>(KEY).then((v) => {
      // What they saved while this was being read stays.
      if (v)
        setS((x) => ({
          papers: { ...v.papers, ...x.papers },
          saved: Array.from(new Set([...x.saved, ...v.saved])),
          projects: [...x.projects, ...v.projects],
        }));
      setLoaded(true);
    });
  }, []);
  useEffect(() => {
    if (loaded) saveJSON(KEY, s);
  }, [s, loaded]);

  useEffect(() => {
    if (!loaded) return;
    return researchSync.attach(createResearchAdapter({ get: () => ref.current, set: setS }));
  }, [loaded]);
  useEffect(() => {
    if (loaded && isOnline) researchSync.schedule(0);
  }, [loaded, isOnline]);

  const now = () => new Date().toISOString();
  const touch = (projectId: string, f: (p: ResearchProject) => ResearchProject) =>
    setS((x) => ({ ...x, projects: x.projects.map((p) => (p.id === projectId ? { ...f(p), updatedAt: now() } : p)) }));

  const value: ResearchContextType = {
    ...s,
    loaded,
    cachePaper: (p) => {
      setS((x) => ({ ...x, papers: { ...x.papers, [p.id]: p } }));
      queue(paperKey(p.id));
    },
    isSaved: (id) => s.saved.includes(id),
    toggleSaved: (p) => {
      setS((x) => ({
        ...x,
        papers: { ...x.papers, [p.id]: p },
        saved: x.saved.includes(p.id) ? x.saved.filter((i) => i !== p.id) : [p.id, ...x.saved],
      }));
      queue(paperKey(p.id));
    },
    createProject: (p) => {
      const id = uid('rp');
      setS((x) => ({
        ...x,
        projects: [
          { ...p, id, sourceIds: [], evidence: [], notes: [], themes: [], citationStyle: 'apa', createdAt: now(), updatedAt: now(), archived: false },
          ...x.projects,
        ],
      }));
      queue(projectKey(id));
      return id;
    },
    updateProject: (id, patch) => {
      touch(id, (p) => ({ ...p, ...patch }));
      queue(projectKey(id), true);
    },
    deleteProject: (id) => {
      setS((x) => ({ ...x, projects: x.projects.filter((p) => p.id !== id) }));
      queue(projectKey(id));
    },
    addSource: (projectId, paper) => {
      setS((x) => ({
        ...x,
        papers: { ...x.papers, [paper.id]: paper },
        projects: x.projects.map((p) =>
          p.id === projectId && !p.sourceIds.includes(paper.id) ? { ...p, sourceIds: [...p.sourceIds, paper.id], updatedAt: now() } : p
        ),
      }));
      queue(sourceKey(projectId, paper.id));
    },
    removeSource: (projectId, paperId) => {
      // The server drops the evidence quoted from it too.
      touch(projectId, (p) => ({
        ...p,
        sourceIds: p.sourceIds.filter((i) => i !== paperId),
        evidence: p.evidence.filter((e) => e.paperId !== paperId),
      }));
      queue(sourceKey(projectId, paperId));
    },
    addEvidence: (projectId, e) => {
      const id = uid('ev');
      touch(projectId, (p) => ({ ...p, evidence: [{ ...e, id, createdAt: now() }, ...p.evidence] }));
      queue(evidenceKey(projectId, id));
    },
    updateEvidence: (projectId, id, patch) => {
      touch(projectId, (p) => ({ ...p, evidence: p.evidence.map((e) => (e.id === id ? { ...e, ...patch } : e)) }));
      queue(evidenceKey(projectId, id), true);
    },
    removeEvidence: (projectId, id) => {
      touch(projectId, (p) => ({ ...p, evidence: p.evidence.filter((e) => e.id !== id) }));
      queue(evidenceKey(projectId, id));
    },
    saveNote: (projectId, n) => {
      const id = n.id ?? uid('rn');
      touch(projectId, (p) => {
        if (n.id) return { ...p, notes: p.notes.map((x) => (x.id === n.id ? { ...x, text: n.text, paperId: n.paperId, updatedAt: now() } : x)) };
        const note: ResearchNote = { id, text: n.text, paperId: n.paperId, createdAt: now(), updatedAt: now() };
        return { ...p, notes: [note, ...p.notes] };
      });
      queue(noteKey(projectId, id), !!n.id);
    },
    removeNote: (projectId, id) => {
      touch(projectId, (p) => ({ ...p, notes: p.notes.filter((n) => n.id !== id) }));
      queue(noteKey(projectId, id));
    },
    projectPapers: (projectId) => {
      const p = s.projects.find((x) => x.id === projectId);
      return (p?.sourceIds ?? []).map((id) => s.papers[id]).filter(Boolean);
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useResearch() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useResearch must be used within a ResearchProvider');
  return c;
}
