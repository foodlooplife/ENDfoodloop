---
name: expo-router param sync + atomic context persist
description: Two recurring correctness traps — secondary-tab state from route params, and multi-field state persistence in FoodLoopContext.
---

## Route-param-driven sub-tab state must sync via effect

When a screen derives a secondary sub-tab (or any view state) from `useLocalSearchParams`, initializing `useState(initialFromParams)` is NOT enough. If the screen is already mounted, navigating to it again with a new query (e.g. `router.dismissTo("/(tabs)/discover?sub=gebucht")`) updates the params but the component does not re-mount, so the initial-state value is stale and the wrong tab shows.

**Fix:** add `useEffect(() => { if (validValue) setSub(params.sub) }, [params.sub])` to sync.

**Why:** expo-router reuses the mounted screen; `useState` initializers run once. This bit the Connect Gebucht-tab deep link.

## Context updaters touching ≥2 state slices must persist atomically

In `FoodLoopContext`, helpers that update two persisted slices (e.g. `rateSession` touches both `sessionRatings` and `bookings`) must compute both next-values then call `persist({ a: nextA, b: nextB })` ONCE. Calling `persist` inside two separate `setState` updater closures races: the second `persist` writes its slice plus a STALE snapshot of the first, dropping the first update after reload.

**Why:** `persist` serializes the whole state object; two calls from different closures don't see each other's pending update. In-memory UI looks fine; only AsyncStorage after restart reveals the loss.

**How to apply:** read current slices from the closure deps, compute `nextX`, set both, persist both together; add the read slices to the `useCallback` deps.
