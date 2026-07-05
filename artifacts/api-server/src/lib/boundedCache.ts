/**
 * Bounded TTL + LRU in-memory cache for public route response caching.
 *
 * Plain `Map`-based caches keyed by request parameters (coordinates, search
 * queries, etc.) grow forever if an attacker iterates through many distinct
 * keys, since expired entries are only skipped on lookup rather than removed.
 * This cache enforces a hard entry-count ceiling with least-recently-used
 * eviction on every insert, in addition to per-entry TTL expiry, so process
 * memory cannot be grown unboundedly by a public, unauthenticated caller.
 */
export class BoundedTtlCache<V> {
  private readonly map = new Map<string, { value: V; exp: number }>();

  constructor(
    private readonly maxEntries: number,
    private readonly ttlMs: number,
  ) {}

  get(key: string): V | undefined {
    const entry = this.map.get(key);
    if (!entry) return undefined;
    if (entry.exp <= Date.now()) {
      this.map.delete(key);
      return undefined;
    }
    // Refresh recency: re-inserting moves this key to the end of Map's
    // iteration order, which is what the eviction loop below treats as "most
    // recently used".
    this.map.delete(key);
    this.map.set(key, entry);
    return entry.value;
  }

  set(key: string, value: V): void {
    this.map.delete(key);
    this.map.set(key, { value, exp: Date.now() + this.ttlMs });
    while (this.map.size > this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey === undefined) break;
      this.map.delete(oldestKey);
    }
  }

  get size(): number {
    return this.map.size;
  }
}
