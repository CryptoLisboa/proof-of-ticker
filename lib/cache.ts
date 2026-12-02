import "server-only";
import { evictLru, touch } from "./lru";

// Small in-process cache for upstream calls.
// - Fresh hits are served for `ttlMs`.
// - Concurrent callers share one in-flight request.
// - When a refresh fails, the last good value is served (stale) for up to
//   `staleMs`, so a 429 from a keyless API does not blank the page.
// Next's fetch data cache skips bodies over 2 MB (the issuer lists are
// bigger), so one cache with the same rules is used for every source.

interface Entry<T> {
  value?: T;
  at: number;
  error?: { message: string; at: number };
  inflight?: Promise<T>;
}

// On globalThis so the page and the route handler (separate module
// instances in one server process) share one cache.
const g = globalThis as typeof globalThis & { __potCache?: Map<string, Entry<unknown>> };
const store = (g.__potCache ??= new Map<string, Entry<unknown>>());
const ERROR_BACKOFF_MS = 10_000;
const MAX_ENTRIES = 500;
const MAX_AGE_MS = 60 * 60_000;

/** Keys come partly from user input (the ticker), so bound the store. */
function prune(now: number) {
  if (store.size < MAX_ENTRIES) return;
  for (const [k, v] of store) {
    if (!v.inflight && now - Math.max(v.at, v.error?.at ?? 0) > MAX_AGE_MS) store.delete(k);
  }
  // Still full: drop least recently used (reads re-insert, see `touch`).
  evictLru(store, MAX_ENTRIES, (v) => Boolean(v.inflight));
}

export interface Cached<T> {
  value: T;
  /** Epoch ms when the value was fetched. */
  fetchedAt: number;
  stale: boolean;
}

export async function cached<T>(
  key: string,
  ttlMs: number,
  load: () => Promise<T>,
  staleMs = 30 * 60_000,
): Promise<Cached<T>> {
  const now = Date.now();
  let e = touch(store, key) as Entry<T> | undefined;
  if (!e) {
    prune(now);
    e = { at: 0 };
    store.set(key, e);
  }

  const hasValue = e.value !== undefined;
  if (hasValue && now - e.at < ttlMs) {
    return { value: e.value as T, fetchedAt: e.at, stale: false };
  }
  // Recently failed: do not hammer the upstream; serve stale or rethrow.
  if (e.error && now - e.error.at < ERROR_BACKOFF_MS) {
    if (hasValue && now - e.at < staleMs) return { value: e.value as T, fetchedAt: e.at, stale: true };
    throw new Error(e.error.message);
  }

  if (!e.inflight) {
    e.inflight = load()
      .then((v) => {
        e.value = v;
        e.at = Date.now();
        e.error = undefined;
        return v;
      })
      .catch((err: unknown) => {
        e.error = { message: err instanceof Error ? err.message : String(err), at: Date.now() };
        throw err;
      })
      .finally(() => {
        e.inflight = undefined;
      });
  }
  try {
    const v = await e.inflight;
    return { value: v, fetchedAt: e.at, stale: false };
  } catch (err) {
    if (hasValue && now - e.at < staleMs) return { value: e.value as T, fetchedAt: e.at, stale: true };
    throw err;
  }
}

/** Fetch JSON with a timeout; throws on non-2xx with the status in the message. */
export async function fetchJson<T>(url: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<T> {
  const res = await fetch(url, {
    ...init,
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  }
  return (await res.json()) as T;
}

/** Like fetchJson, for text bodies (CSV). */
export async function fetchText(url: string, init: RequestInit = {}, timeoutMs = 10_000): Promise<string> {
  const res = await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
  return res.text();
}
