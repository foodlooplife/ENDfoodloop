---
name: Sync merge deletion tombstones
description: How deliberate deletions survive the id-union snapshot merge (gutSourceTombstones pattern)
---

# Sync merge deletion tombstones

The per-entity snapshot merge unions id-keyed arrays, which resurrects entries a user deliberately removed on one device (the other device's snapshot still carries them).

**Rule:** deliberate removals of id-keyed entries need a persisted tombstone map (`<field>Tombstones: Record<id, removedAt ms>`). Merge tombstones key-wise taking the MAX timestamp; after merging, drop array entries whose tombstone is newer than the entry's `addedAt` (missing `addedAt` = 0, tombstone wins).

**Why:** union-by-id cannot distinguish "added on B" from "removed on A". First applied to `gutSourceTombstones` / `gutHealthQuickSources`; shop entries have deterministic ids (`shop-<productId>`), so a re-add must stamp a fresh `addedAt` to beat an older tombstone — never clear the tombstone on re-add (clearing itself gets resurrected by the map union).

**How to apply:** if another id-keyed field gains user-facing deletion of long-lived entries (not append-only logs), add a `{ tombstoneKey, arrayKey, addedAtKeys }` entry to `TOMBSTONE_FIELDS` in the snapshot merge, stamp `addedAt` on (re-)adds AND on Undo/restore, and persist the tombstone map alongside the array. Also filter defensively in the apply-server-snapshot hydrate path.

Applied so far: gut sources (`addedAt`), own supplements (`supplementTombstones`, `addedAt`), fuel intakes (`fuelIntakeTombstones`, uses the log timestamp `at`), meal favorites (`mealFavoriteTombstones`, `addedAt` falling back to `createdAt` so a favorite saved after a removal survives without a restamp), standard meals (`standardMealTombstones`, `addedAt`→`createdAt`), workout templates (`workoutTemplateTombstones`, `addedAt`→`createdAt`). Undo callbacks (`restoreUserSupplement`, `restoreMealFavorite`, `restoreStandardMeal`) re-insert the same id with a fresh `addedAt`; `createdAt` stays the original save time.

Gotcha found while applying: a field can be in the persist deps AND in `Persisted` yet missing from the base blob object inside `persist()` — then every unrelated persist silently drops the key from storage (standardMeals had this). When adding a synced field, verify all FIVE places: base blob, deps array, `Persisted` type, hydrate path, apply-server-snapshot path.
