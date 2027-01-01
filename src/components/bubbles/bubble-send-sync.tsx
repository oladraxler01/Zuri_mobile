import { useEffect, useRef } from 'react';
import { useMaterials } from '@/context/materials-context';
import { useKeepTrying } from '@/hooks/use-keep-trying';
import { shouldWait } from '@/services/background-problem';
import { addClassFile } from '@/services/class-pack-api';
import { ApiError } from '@/services/lecture-api';
import type { BubbleSend, Material } from '@/types/material';

const due = (m: Material) => (m.serverId && m.uploaded ? (m.sendTo ?? []).filter((s) => !s.error) : []);

/**
 * Puts each uploaded file into the bubbles it was sent to. What is waiting is kept with the file, so closing
 * Zuri or losing the connection doesn't lose it, and Zuri keeps one copy however often it's asked.
 */
export function BubbleSendSync() {
  const { materials, loaded, updateMaterial } = useMaterials();
  const latest = useRef(materials);
  useEffect(() => {
    latest.current = materials;
  });
  const running = useRef(false);
  const waiting = materials.flatMap((m) => due(m).map((s) => `${m.id}:${s.pack}:${s.course ?? ''}`)).join();

  const go = async () => {
    if (running.current) return;
    running.current = true;
    try {
      for (const m of latest.current) {
        for (const s of due(m)) {
          const rest = (change?: BubbleSend) => {
            const now = latest.current.find((x) => x.id === m.id)?.sendTo ?? [];
            const left = now.flatMap((x) => (x.pack === s.pack && x.course === s.course ? (change ? [change] : []) : [x]));
            latest.current = latest.current.map((x) => (x.id === m.id ? { ...x, sendTo: left } : x));
            updateMaterial(m.id, { sendTo: left.length ? left : undefined });
          };
          try {
            await addClassFile(s.pack, { material_id: m.serverId!, title: s.title, ...(s.course && { pack_course_id: s.course }) });
            rest();
          } catch (e) {
            if (shouldWait(e)) return; // no connection: all of them wait
            if (e instanceof ApiError && e.status && e.status < 500 && e.status !== 429) rest({ ...s, error: e.message });
            // Zuri's own trouble: tried again in a minute.
          }
        }
      }
    } finally {
      running.current = false;
    }
  };
  useKeepTrying(loaded, !!waiting, go);
  const run = useRef(go);
  useEffect(() => {
    run.current = go;
  });
  useEffect(() => {
    if (loaded && waiting) run.current();
  }, [loaded, waiting]);
  return null;
}
