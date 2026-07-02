---
name: Persist blob key omission
description: FoodLoop persist() must list every persisted state field in the data object literal, not just the deps array — a missing key silently drops user data on the next unrelated persist.
---

# Persist blob key omission

**Rule:** Any state that should survive a reload must appear in THREE places in FoodLoopContext's `persist()`: (1) the `data` object literal, (2) the `useCallback` deps array, and (3) a hydrate rule. The deps array and the data literal can silently drift apart — TypeScript does not catch a key missing from the literal when the `Persisted` field is optional.

**Why:** `standardMeals` was in the deps array and in `Persisted`, but missing from the `data` literal. Every persist call without an explicit `standardMeals` patch wrote a blob WITHOUT the key, so the next reload fell back to demo seeds — user-created Standardmahlzeiten were silently lost after any unrelated action (e.g. logging a meal).

**How to apply:** When adding a persisted field, grep for an existing field (e.g. `mealFavorites`) and mirror all its occurrences. Hydrate rules for deliberately emptiable lists must use key-presence (`"key" in blob`), extracted as pure functions in `lib/*Migration.ts` with `node --import tsx --test` coverage (see `lib/standardMealMigration.ts`, `lib/gutSourceMerge.ts`).
