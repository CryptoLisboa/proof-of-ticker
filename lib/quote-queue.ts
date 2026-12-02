// Bounded, coalescing queue for Jupiter quotes (pure: no network).
// - identical in-flight keys share one run
// - at most `maxPending` runs wait; beyond that the caller gets `busy`
export const BUSY = Symbol("busy");

export function createBoundedQueue(maxPending: number, gap: () => number) {
  let chain: Promise<unknown> = Promise.resolve();
  let lastCall = 0;
  let pending = 0;
  const inflight = new Map<string, Promise<unknown>>();

  return {
    get pending() {
      return pending;
    },
    run<T>(key: string, fn: () => Promise<T>): Promise<T | typeof BUSY> {
      const hit = inflight.get(key);
      if (hit) return hit as Promise<T>;
      if (pending >= maxPending) return Promise.resolve(BUSY);
      pending++;
      const go = async () => {
        try {
          const wait = lastCall + gap() - Date.now();
          if (wait > 0) await new Promise((r) => setTimeout(r, wait));
          lastCall = Date.now();
          return await fn();
        } finally {
          pending--;
        }
      };
      const p = chain.then(go, go).finally(() => inflight.delete(key));
      inflight.set(key, p);
      chain = p.catch(() => undefined);
      return p;
    },
  };
}
