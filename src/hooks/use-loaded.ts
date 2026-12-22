import { useCallback, useEffect, useState } from 'react';

/**
 * Load something from the server when a screen opens. `key` says what is asked
 * for (null: nothing yet); a late answer for an earlier key is dropped.
 * `reload` keeps what's on screen until the new answer comes.
 */
export function useLoaded<T>(key: string | null, load: () => Promise<T>) {
  const [answer, setAnswer] = useState<{ key: string; data?: T; error?: string } | null>(null);

  const ask = useCallback(
    async (live: () => boolean) => {
      if (!key) return;
      try {
        const data = await load();
        if (live()) setAnswer({ key, data });
      } catch (e) {
        const error = e instanceof Error ? e.message : 'Something went wrong. Try again.';
        if (live()) setAnswer({ key, error });
      }
    },
    // `load` is a fresh function on every render; `key` stands for it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key]
  );
  useEffect(() => {
    let live = true;
    ask(() => live);
    return () => {
      live = false;
    };
  }, [ask]);

  const now = answer && answer.key === key ? answer : null;
  return {
    data: now?.data,
    error: now?.error,
    loading: !!key && !now,
    reload: () => ask(() => true),
    setData: (data: T) => key && setAnswer({ key, data }),
  };
}
