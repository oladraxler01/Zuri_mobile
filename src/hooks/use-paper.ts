import { useEffect, useState } from 'react';
import { useResearch } from '@/context/research-context';
import { getPaper } from '@/services/scholar-api';
import type { Paper } from '@/types/research';

/** Papers looked at since the app opened, so a paper's own pages don't load it again. */
const seen = new Map<string, Paper>();

export function usePaper(id: string) {
  const research = useResearch();
  const kept = research.papers[id];
  const [paper, setPaper] = useState<Paper | undefined>(kept ?? seen.get(id));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    getPaper(id)
      .then((p) => {
        seen.set(id, p);
        if (!live) return;
        setPaper(p);
        if (kept) research.cachePaper(p);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
    // Once per paper; the saved copy is only a starting point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, attempt]);

  const retry = () => {
    setFailed(false);
    setAttempt(attempt + 1);
  };
  return { paper, failed: failed && !paper, retry };
}
