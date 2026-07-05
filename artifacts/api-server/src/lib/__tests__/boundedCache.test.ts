/**
 * Unit tests: BoundedTtlCache enforces both a max entry-count ceiling (LRU
 * eviction) and per-entry TTL expiry, so a public unauthenticated caller
 * iterating through many distinct cache keys cannot grow process memory
 * without bound.
 */

import { describe, it, expect, vi, afterEach } from "vitest";
import { BoundedTtlCache } from "../boundedCache";

describe("BoundedTtlCache", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns undefined for a missing key", () => {
    const cache = new BoundedTtlCache<number>(10, 1_000);
    expect(cache.get("missing")).toBeUndefined();
  });

  it("stores and retrieves a value within TTL", () => {
    const cache = new BoundedTtlCache<number>(10, 1_000);
    cache.set("a", 1);
    expect(cache.get("a")).toBe(1);
  });

  it("expires entries after the TTL elapses", () => {
    vi.useFakeTimers();
    const cache = new BoundedTtlCache<number>(10, 1_000);
    cache.set("a", 1);
    vi.advanceTimersByTime(1_001);
    expect(cache.get("a")).toBeUndefined();
  });

  it("never exceeds maxEntries, even with many distinct keys", () => {
    const MAX = 50;
    const cache = new BoundedTtlCache<number>(MAX, 60_000);
    for (let i = 0; i < 500; i++) {
      cache.set(`key-${i}`, i);
      expect(cache.size).toBeLessThanOrEqual(MAX);
    }
    expect(cache.size).toBe(MAX);
  });

  it("evicts least-recently-used entries first once over capacity", () => {
    const cache = new BoundedTtlCache<number>(2, 60_000);
    cache.set("a", 1);
    cache.set("b", 2);
    // Touch "a" so it becomes most-recently-used.
    cache.get("a");
    cache.set("c", 3); // should evict "b", not "a"
    expect(cache.get("a")).toBe(1);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("c")).toBe(3);
  });
});
