import { ApiError } from '@/services/api-client';

/** A provider's state, as the sync adapters see it. `get` is always current. */
export interface Store<S> {
  get(): S;
  set(fn: (s: S) => S): void;
}

/** "Everything" for a first catch-up. */
export const EPOCH = '1970-01-01T00:00:00Z';

/** A field from a response, whether or not the gateway wrapped it in `data`. */
export function field<T = any>(json: any, key: string): T | undefined {
  if (json && typeof json === 'object') {
    if (key in json) return json[key] as T;
    if (json.data && typeof json.data === 'object' && key in json.data) return json.data[key] as T;
  }
  return undefined;
}

/** The response object itself (unwrapping `data` when the gateway added it). */
export function body<T = any>(json: any): T {
  if (json && typeof json === 'object' && json.data && typeof json.data === 'object' && !Array.isArray(json.data) && !('id' in json)) {
    return json.data as T;
  }
  return json as T;
}

export function newer(a: string | undefined, b: string | undefined): string | undefined {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(b) > Date.parse(a) ? b : a;
}

/** The server's current copy from a 409 answer (`detail.current`). */
export function conflictCurrent<T = any>(e: unknown): T | undefined {
  if (!(e instanceof ApiError)) return undefined;
  const b = e.body;
  return (b?.detail?.current ?? b?.error?.detail?.current ?? b?.data?.detail?.current) as T | undefined;
}

/** 409 because the item was deleted on another device (not a plain conflict). */
export function isDeletedElsewhere(e: unknown): boolean {
  return e instanceof ApiError && e.status === 409 && /deleted/i.test(e.code ?? '');
}

/** Run `fn` over `items` with at most `limit` at a time. */
export async function pMap<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

export const enc = encodeURIComponent;
