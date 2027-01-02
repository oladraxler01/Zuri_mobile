import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { Directory, File, Paths } from 'expo-file-system';
import type { BubbleSend, Material, MaterialCategory, MaterialVisibility } from '@/types/material';
import { processMaterial } from '@/services/material-api';
import { ApiError } from '@/services/lecture-api';
import { currentUser, onAuthChange, sameStudent } from '@/services/api-client';
import { announceChange, onRemoteChange } from '@/services/device-sync';
import {
  deleteServerMaterial,
  listServerMaterials,
  renameServerMaterial,
  type ServerMaterial,
} from '@/services/upload-api';
import { loadJSON, removeKey, saveJSON, STORAGE_KEYS } from '@/utils/storage';
import { useNetwork } from '@/context/network-context';
import { onReset } from '@/utils/reset';
import { useKeepTrying } from '@/hooks/use-keep-trying';
import { shouldWait } from '@/services/background-problem';
import { useAcademic } from '@/context/academic-context';
import { useLectures } from '@/context/lectures-context';
import { relinkToCourses } from '@/utils/course-links';

export interface NewMaterial {
  uri: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
  courseId?: string;
  courseCode?: string;
  courseTitle?: string;
  category: MaterialCategory;
  visibility: MaterialVisibility;
  /** Bubbles it goes into once it has uploaded. */
  sendTo?: BubbleSend[];
}

interface MaterialsContextType {
  materials: Material[];
  loaded: boolean;
  getMaterial: (id: string) => Material | undefined;
  addMaterial: (input: NewMaterial) => string;
  updateMaterial: (id: string, patch: Partial<Material>) => void;
  retryMaterial: (id: string) => void;
  deleteMaterial: (id: string) => void;
  /** Rename here and on the server (PUT /materials/:id). Throws if the server refuses. */
  renameMaterial: (id: string, title: string) => Promise<void>;
  /** Bring in materials uploaded from another phone (GET /materials). */
  syncFromServer: () => Promise<void>;
  syncing: boolean;
}

/** Server material ids whose delete still has to reach the server (offline when deleted). */
const PENDING_DELETES_KEY = 'zuri.materials.pending-deletes.v1';

/** Announced to Zuri, but the file itself never arrived (yet): there is nothing to show or open. */
const neverArrived = (s: ServerMaterial) => String(s.processing_status ?? '').toLowerCase() === 'pending';

/** A material that exists on the server but not on this phone (e.g. uploaded from another device). */
function fromServer(s: ServerMaterial): Material {
  const status = String(s.processing_status ?? '').toLowerCase();
  const title = s.title || 'Document';
  return {
    id: `srv_${s.id}`,
    serverId: s.id,
    uploaded: true,
    name: title,
    mimeType: s.mime_type || undefined,
    sizeBytes: typeof s.file_size === 'number' && s.file_size > 0 ? s.file_size : undefined,
    uri: '',
    addedAt: s.created_at || new Date().toISOString(),
    category: 'other',
    visibility: 'private',
    status: status === 'completed' ? 'ready' : status === 'failed' ? 'failed' : status === 'processing' ? 'processing' : 'failed',
    error: status === 'failed' ? 'Zuri couldn’t read this file.' : undefined,
    analysis:
      status === 'completed'
        ? { source: 'server', title, summary: '', concepts: [], questions: [], passages: [] }
        : undefined,
  };
}

const MaterialsContext = createContext<MaterialsContextType | undefined>(undefined);

/** Copy the picked file into the app's own storage so it stays available. */
function persistFile(tempUri: string, id: string, name: string): string {
  if (Platform.OS === 'web') return tempUri;
  try {
    const dir = new Directory(Paths.document, 'materials');
    if (!dir.exists) dir.create({ intermediates: true });
    const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : '';
    const dest = new File(dir, `${id}${ext}`);
    // copy() is async in this SDK: copy synchronously so the file is complete before it's used.
    if (dest.exists) dest.delete();
    new File(tempUri).copySync(dest);
    return dest.uri;
  } catch (e) {
    console.warn('Could not keep a copy of the material', e);
    return tempUri;
  }
}

function deleteFile(uri?: string) {
  if (!uri || Platform.OS === 'web') return;
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // already gone
  }
}

export function MaterialsProvider({ children }: { children: React.ReactNode }) {
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loaded, setLoaded] = useState(false);

  // "Delete all my data" empties this store.
  useEffect(
    () =>
      onReset(() => {
        ref.current = []; // at once: the next student's sign-in starts sending straight after this
        setMaterials([]);
        pendingDeletes.current = [];
        removeKey(PENDING_DELETES_KEY);
      }),
    []
  );
  const ref = useRef<Material[]>([]);
  ref.current = materials;
  const { isOnline } = useNetwork();
  const onlineRef = useRef(isOnline);
  onlineRef.current = isOnline;
  const running = useRef(new Set<string>());
  const pendingDeletes = useRef<string[]>([]);
  const [deletesWait, setDeletesWait] = useState(false);
  const saveDeletes = useCallback(() => {
    setDeletesWait(pendingDeletes.current.length > 0);
    saveJSON(PENDING_DELETES_KEY, pendingDeletes.current);
  }, []);
  const [syncing, setSyncing] = useState(false);
  // A lecture's words are kept on Zuri as a file. Here it is the lecture already, not one more file.
  const { lectures } = useLectures();
  const lectureFiles = useMemo(() => new Set(lectures.flatMap((l) => (l.serverId ? [l.serverId] : []))), [lectures]);
  const ofLecture = useRef(lectureFiles);
  ofLecture.current = lectureFiles;
  const shown = useMemo(() => materials.filter((m) => !m.serverId || !lectureFiles.has(m.serverId)), [materials, lectureFiles]);
  const titles = useRef(new Map<string, string>()); // material id → course title (for processing)

  useEffect(() => {
    loadJSON<string[]>(PENDING_DELETES_KEY).then((ids) => {
      pendingDeletes.current = [...(ids ?? []), ...pendingDeletes.current];
      setDeletesWait(pendingDeletes.current.length > 0);
    });
    loadJSON<Material[]>(STORAGE_KEYS.materials).then((saved) => {
      if (saved) {
        setMaterials(
          saved.map((m) => (m.status === 'uploading' || m.status === 'processing' ? { ...m, status: 'waiting' } : m))
        );
      }
      setLoaded(true);
    });
  }, []);

  useEffect(() => {
    if (loaded) saveJSON(STORAGE_KEYS.materials, materials);
  }, [materials, loaded]);

  // Documents whose course id no longer exists find their course again by code (BUG-016).
  const { state: academic } = useAcademic();
  useEffect(() => {
    if (!loaded) return;
    const next = relinkToCourses(ref.current, academic.courses);
    if (next) setMaterials(next);
  }, [loaded, academic.courses]);

  const updateMaterial = useCallback((id: string, patch: Partial<Material>) => {
    setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }, []);

  const run = useCallback(
    async (m: Material) => {
      if (running.current.has(m.id)) return;
      if (!onlineRef.current) {
        updateMaterial(m.id, { status: 'waiting', progress: 0 });
        return;
      }
      running.current.add(m.id);
      updateMaterial(m.id, { status: m.uploaded ? 'processing' : 'uploading', progress: 0, error: undefined });
      try {
        const analysis = await processMaterial(
          {
            uri: m.uri,
            name: m.name,
            mimeType: m.mimeType,
            courseCode: m.courseCode,
            courseTitle: titles.current.get(m.id),
            category: m.category,
            sizeBytes: m.sizeBytes,
            serverId: m.serverId,
            uploaded: m.uploaded,
            onServerId: (serverId) => {
              if (ref.current.some((x) => x.id === m.id)) return updateMaterial(m.id, { serverId });
              // Deleted while its copy on Zuri was being made: that one goes too.
              pendingDeletes.current = [...pendingDeletes.current, serverId];
              saveDeletes();
            },
            onUploaded: () => updateMaterial(m.id, { uploaded: true }),
          },
          (stage, progress) => updateMaterial(m.id, { status: stage, progress })
        );
        updateMaterial(m.id, { status: 'ready', progress: 1, analysis });
        announceChange('materials');
      } catch (e) {
        const now = ref.current.find((x) => x.id === m.id);
        if (e instanceof ApiError && e.status === 404 && now?.serverId) {
          // Zuri no longer has it. Read there before: deleted on another device. Never got there: send it as new.
          if (now.uploaded) setMaterials((prev) => prev.filter((x) => x.id !== m.id));
          else updateMaterial(m.id, { status: 'waiting', progress: 0, serverId: undefined, error: undefined });
        } else if (shouldWait(e)) {
          updateMaterial(m.id, { status: 'waiting', progress: 0, error: e.message });
        } else if (e instanceof ApiError && e.kind === 'still-processing') {
          // Uploaded, but the server isn't done yet: keep showing "processing"
          // and check again in a minute (also on next launch).
          updateMaterial(m.id, { status: 'processing', progress: 1, error: undefined });
          setTimeout(() => {
            const latest = ref.current.find((x) => x.id === m.id);
            if (latest?.status === 'processing') run(latest);
          }, 60_000);
        } else {
          updateMaterial(m.id, {
            status: 'failed',
            error: e instanceof Error ? e.message : 'This file could not be processed.',
          });
        }
      } finally {
        running.current.delete(m.id);
      }
    },
    [updateMaterial, saveDeletes]
  );

  const goAgain = () => ref.current.filter((m) => m.status === 'waiting').forEach((m) => run(m));

  const addMaterial = useCallback(
    (input: NewMaterial) => {
      // The random part keeps files added at the same moment apart.
      const id = `mat_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
      const m: Material = {
        id,
        courseId: input.courseId,
        courseCode: input.courseCode,
        name: input.name,
        mimeType: input.mimeType,
        sizeBytes: input.sizeBytes,
        uri: persistFile(input.uri, id, input.name),
        addedAt: new Date().toISOString(),
        category: input.category,
        visibility: input.visibility,
        sendTo: input.sendTo,
        status: 'uploading',
        progress: 0,
      };
      if (input.courseTitle) titles.current.set(id, input.courseTitle);
      ref.current = [m, ...ref.current];
      setMaterials((prev) => [m, ...prev]);
      run(m);
      return id;
    },
    [run]
  );

  const retryMaterial = useCallback(
    (id: string) => {
      const m = ref.current.find((x) => x.id === id);
      if (m) run(m);
    },
    [run]
  );

  const flushDeletes = useCallback(async () => {
    if (!currentUser() || !pendingDeletes.current.length) return;
    const check = sameStudent();
    for (const serverId of [...pendingDeletes.current]) {
      try {
        check();
        await deleteServerMaterial(serverId);
        pendingDeletes.current = pendingDeletes.current.filter((x) => x !== serverId);
      } catch (e) {
        if (!(e instanceof ApiError) || e.kind !== 'server') break; // offline or signed out: later
        // The server has a problem with this one: it is tried again next time, the others go on.
      }
    }
    saveDeletes();
  }, [saveDeletes]);
  useKeepTrying(loaded, deletesWait || materials.some((m) => m.status === 'waiting'), () => {
    goAgain();
    flushDeletes();
  });

  const deleteMaterial = useCallback(
    (id: string) => {
      const m = ref.current.find((x) => x.id === id);
      deleteFile(m?.uri);
      setMaterials((prev) => prev.filter((x) => x.id !== id));
      if (m?.serverId) {
        pendingDeletes.current = [...pendingDeletes.current.filter((x) => x !== m.serverId), m.serverId];
        saveDeletes();
        flushDeletes().then(() => announceChange('materials'));
      }
    },
    [flushDeletes, saveDeletes]
  );

  const renameMaterial = useCallback(async (id: string, title: string) => {
    const clean = title.trim();
    const m = ref.current.find((x) => x.id === id);
    if (!m || !clean) return;
    if (m.serverId && currentUser()) {
      await renameServerMaterial(m.serverId, clean);
      announceChange('materials');
    }
    setMaterials((prev) =>
      prev.map((x) => (x.id === id ? { ...x, analysis: x.analysis ? { ...x.analysis, title: clean } : x.analysis, name: x.analysis ? x.name : clean } : x))
    );
  }, []);

  /** The last time the list was asked for, it didn't come. */
  const [behind, setBehind] = useState(false);
  const syncFromServer = useCallback(async () => {
    if (!currentUser()) return;
    setSyncing(true);
    const check = sameStudent();
    try {
      await flushDeletes();
      // One that finished while the list was on its way isn't in it, and isn't gone either.
      const asked = new Set(ref.current.filter((m) => m.uploaded).map((m) => m.serverId));
      const server = await listServerMaterials();
      check();
      const known = new Set(ref.current.map((m) => m.serverId).filter(Boolean));
      const deleted = new Set(pendingDeletes.current);
      const missing = server.filter((s) => s.id && !neverArrived(s) && !ofLecture.current.has(s.id) && !known.has(s.id) && !deleted.has(s.id)).map(fromServer);

      // Deleted or renamed on another device. Only trust "gone" when we have the full list.
      const byId = new Map(server.map((s) => [s.id, s]));
      const complete = server.length < 300;
      setMaterials((prev) => {
        let changed = false;
        const next = prev
          .filter((m) => {
            const s = m.serverId ? byId.get(m.serverId) : undefined;
            const left = complete && asked.has(m.serverId) && !s && (m.status === 'ready' || m.status === 'failed');
            // Older versions listed files that never arrived, and lectures.
            const fromList = m.id === `srv_${m.serverId}`;
            const gone = left || (fromList && ((s && neverArrived(s)) || ofLecture.current.has(m.serverId!)));
            if (gone) {
              changed = true;
              deleteFile(m.uri);
            }
            return !gone;
          })
          .map((m) => {
            const s = m.serverId ? byId.get(m.serverId) : undefined;
            if (s?.title && m.analysis && m.analysis.title !== s.title && m.status === 'ready') {
              changed = true;
              return { ...m, analysis: { ...m.analysis, title: s.title } };
            }
            return m;
          });
        return changed ? next : prev;
      });

      if (missing.length) {
        setMaterials((prev) => {
          const have = new Set(prev.map((m) => m.serverId).filter(Boolean));
          const add = missing.filter((m) => !have.has(m.serverId));
          return [...prev, ...add].sort((a, b) => b.addedAt.localeCompare(a.addedAt));
        });
        // Ones still being read on the server: keep checking.
        missing.filter((m) => m.status === 'processing').forEach((m) => setTimeout(() => run(m), 500));
      }
      setBehind(false);
    } catch (e) {
      setBehind(true);
      console.warn('[materials] sync from server failed', e);
    } finally {
      setSyncing(false);
    }
  }, [flushDeletes, run]);

  // Sync when the app opens signed in and until the list has come, and on every sign-in.
  useKeepTrying(loaded, behind, syncFromServer);
  useEffect(() => {
    if (!loaded) return;
    return onAuthChange((user) => {
      if (user) syncFromServer();
    });
  }, [loaded, syncFromServer]);

  // Another of the student's devices changed their materials: re-sync.
  useEffect(() => {
    if (!loaded) return;
    return onRemoteChange('materials', () => {
      syncFromServer();
    });
  }, [loaded, syncFromServer]);

  const getMaterial = useCallback((id: string) => shown.find((m) => m.id === id), [shown]);

  return (
    <MaterialsContext.Provider
      value={{
        materials: shown,
        loaded,
        getMaterial,
        addMaterial,
        updateMaterial,
        retryMaterial,
        deleteMaterial,
        renameMaterial,
        syncFromServer,
        syncing,
      }}
    >
      {children}
    </MaterialsContext.Provider>
  );
}

export function useMaterials() {
  const ctx = useContext(MaterialsContext);
  if (!ctx) throw new Error('useMaterials must be used within a MaterialsProvider');
  return ctx;
}
