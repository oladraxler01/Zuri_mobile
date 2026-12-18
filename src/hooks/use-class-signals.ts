import { useEffect, useState } from 'react';
import { useSession } from '@/context/session-context';
import { getLecturerSignals, type LecturerClassSignalDTO } from '@/services/academic-api';

/** undefined: loading · null: not available for this course · list: real signals, worst first. */
export type SignalsState = LecturerClassSignalDTO[] | null | undefined;

/**
 * Real class struggle signals for each course code, from
 * GET /academic/courses/:code/lecturer-signals. No sample figures: a course
 * the server can't report on is null, and the screen says so.
 */
export function useClassSignals(courseCodes: string[]): Record<string, SignalsState> {
  const { user } = useSession();
  const key = courseCodes.join('|');
  const [state, setState] = useState<Record<string, SignalsState>>({});

  useEffect(() => {
    let live = true;
    const codes = key ? key.split('|') : [];
    if (!user) {
      setState(Object.fromEntries(codes.map((c) => [c, null])));
      return;
    }
    setState(Object.fromEntries(codes.map((c) => [c, undefined])));
    codes.forEach((code) => {
      getLecturerSignals(code)
        .then((list) => list.slice().sort((a, b) => b.struggling_percentage - a.struggling_percentage))
        .catch(() => null)
        .then((v) => {
          if (live) setState((s) => ({ ...s, [code]: v }));
        });
    });
    return () => {
      live = false;
    };
  }, [user, key]);

  return state;
}
