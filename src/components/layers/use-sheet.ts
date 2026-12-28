import { useCallback, useEffect, useRef, useState } from 'react';

/** Longer than a sheet takes to close (theme/components/bottom-sheet). */
const CLOSE_MS = 280;

/**
 * Which one of a screen's sheets is open. Going from one sheet to another waits for
 * the first to close: an iPhone refuses to show a second one on top of it.
 */
export function useSheet<K extends string>() {
  const [sheet, set] = useState<K | null>(null);
  const now = useRef<K | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const show = useCallback((next: K | null) => {
    if (timer.current) clearTimeout(timer.current);
    const switching = !!now.current && !!next && next !== now.current;
    now.current = next;
    if (!switching) return set(next);
    set(null);
    timer.current = setTimeout(() => set(next), CLOSE_MS);
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return [sheet, show] as const;
}
