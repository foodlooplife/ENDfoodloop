// Pure merge logic for gut-health quick sources — extracted from
// FoodLoopContext so it can run under `node --import tsx --test` (no
// react-native imports). Pattern mirrors lib/supplementMigration.ts.
//
// Contract (AsyncStorage hydrate + server-snapshot path):
// - Curated defaults always come fresh from code, so info texts and NEW
//   curated defaults appear immediately after an app update.
// - Persisted custom/shop entries are re-appended by id; anything whose id
//   collides with a curated default is dropped (defaults win, no duplicates).
// - Defensive tombstone filter: the removal path pre-filters, but a raw
//   server snapshot may still carry both a custom entry and its newer removal
//   tombstone — the tombstone wins unless the entry was (re-)added afterwards
//   (fresh `addedAt` beats an older `removedAt`).

import type { GutHealthQuickSource } from "./types";

/**
 * Merge the curated defaults (fresh from code) with the persisted
 * custom/shop entries. Deterministic and order-stable: defaults first (in
 * code order), then the surviving persisted customs (in persisted order).
 */
export function mergeGutHealthQuickSources(
  defaults: GutHealthQuickSource[],
  persisted: GutHealthQuickSource[] | null | undefined,
  tombstones: Record<string, number> = {},
): GutHealthQuickSource[] {
  const defaultIds = new Set(defaults.map((d) => d.id));
  return [
    ...defaults,
    ...(persisted ?? []).filter((s) => {
      if (defaultIds.has(s.id)) return false;
      const removedAt = tombstones[s.id];
      if (typeof removedAt !== "number") return true;
      return typeof s.addedAt === "number" && s.addedAt > removedAt;
    }),
  ];
}
