---
name: Demo mode removal — where fake content hides
description: Places demo/fake content hid beyond the obvious demoData.ts blocks when removing FoodLoop's app-wide demo mode.
---

When removing "demo mode" style content, grep for the word `demo`/`Investor` itself, not just known data-file blocks — fake content leaks into small corners:

- A whole extra screen (`investor.tsx`-style fabricated metrics dashboards) can exist with its own route registration (`_layout.tsx` Stack.Screen) and a nav button elsewhere (e.g. profile settings) — all three must be removed together, plus any now-dead types it alone used.
- Static FAQ/help copy can describe a demo bypass account in plain prose (not code) — these don't show up in code searches for identifiers, only in a text grep across `.tsx` string literals.
- A "data source" or "connection" list can have one entry that is *always* `connected: true` regardless of real state — this silently inflates a "N sources connected" count for every real user. Check every hardcoded array of connection/audit/source objects for an always-true flag.
- An OAuth/connect success path can carry a `demoMode` boolean end-to-end (OpenAPI schema -> server route -> generated client -> hook -> UI alert) that tells the user their real-looking connection was "simulated with synthetic demo data." This requires removing it from the spec + regenerating codegen, not just the UI alert.
- A legitimate architectural fallback (e.g. an offline/local score computation that mirrors a server computation) may be *named* "demo" in code/types without actually containing fake data — verify what backs it (real neutral defaults vs. generated fake history) before deciding whether to keep the mechanism and only reword misleading user-facing labels.

**Why:** grepping only for known exported const names (`demoFeed`, `demoClubs`, etc.) misses screens, hardcoded UI copy, and boolean flags that were never in the obvious "demo data" file.

**How to apply:** after removing the known data blocks, do a final grep pass for `demo|Investor|fake|synthetic|simuliert` (and the German equivalents) across the whole app before declaring the removal complete.

- A whole synthetic-data-generator module can be *imported but never called* from its route (e.g. `generateDemoSamples`/`generateCgmDemoSamples` in a wearable OAuth route) — a plain grep for the function name finds the import, but you must also grep for the call site (`fnName(`) to confirm it's actually dead vs. live. When dead, delete the generator but extract any co-located legitimate helpers (e.g. provider-registry validation/display-name lookups) into a non-demo module first.
- A hook's `source: "server" | "demo"` union with a local-context-derived fallback (e.g. Wrapped built from offline history when signed out) must become `data: T | null` once the fallback is removed — check every consumer for non-null assumptions (`.data.field`) and add a genuine empty-state render, not just delete the branch.
- A `status === "loading"` UI branch can silently substitute a real *static* catalog (not fake data, e.g. a curated product list) as if it were the live fetch result — even though the catalog content itself is legitimate, presenting it during loading/error as authoritative server data is the same anti-pattern; fix by matching the same empty-list behavior already used for the error state.
