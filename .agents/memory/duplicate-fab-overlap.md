---
name: Duplicate floating FAB overlap
description: Today screen had two stacked round "+" FABs at nearly the same bottom-right position; pattern to check for when a new local floating action button is added.
---

The Today tab (`app/(tabs)/index.tsx`) once rendered its own local floating "Quick Loop" FAB in addition to the global `QuickAddFAB` (mounted app-wide in `app/(tabs)/_layout.tsx`). Both were round, right:20, "+" icon, with bottom offsets only ~6px apart — they visually stacked on top of each other. Users described this as buttons "overlapping" even though the exact icon/label they named didn't match either button precisely (visual confusion between two near-identical round FABs).

**Why:** any new floating action button added to an individual tab screen risks colliding with the global `QuickAddFAB`, since that FAB is always present across tabs. This exact class of bug ("share/quick button overlap") had already been reported and fixed once before in git history, then reintroduced by a redundant per-screen FAB.

**How to apply:** before adding any new `position: "absolute"` floating button to a tab screen, check `components/QuickAddFAB.tsx` and `app/(tabs)/_layout.tsx` for the global FAB's bottom offset and give new local FABs a clearly distinct vertical position (or better, fold the action into an existing inline row/tile instead of adding another floating button). Prefer removing redundant floating buttons over just nudging offsets, since duplicated entry points (e.g. a "Mehr" tile already opening the same modal) are the real problem.
