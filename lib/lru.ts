// Map-as-LRU helpers: a Map iterates in insertion order, so re-inserting a key
// on read moves it to the "most recent" end.
export function touch<K, V>(m: Map<K, V>, key: K): V | undefined {
  if (!m.has(key)) return undefined;
  const v = m.get(key) as V;
  m.delete(key);
  m.set(key, v);
  return v;
}

/** Delete least-recently-used entries (skipping `keep`) until size < max. */
export function evictLru<K, V>(m: Map<K, V>, max: number, keep: (v: V) => boolean = () => false) {
  for (const [k, v] of m) {
    if (m.size < max) break;
    if (!keep(v)) m.delete(k);
  }
}
