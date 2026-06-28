---
name: Pillar engine test runner
description: How the FoodLoop pillar-engine regression tests run, and the node type-stripping gotcha behind the runner choice.
---

# Pillar engine regression tests (artifacts/health-coach)

`lib/pillarEngines.test.ts` guards the temporal invariants (determinism, today
counted once in load windows, `sleepRootCause` prior day, HRV baseline excludes
today, no NaN on empty/minimal histories). Run: `pnpm --filter @workspace/health-coach run test`.

## Runner choice gotcha
Tests run via `node --import tsx --test`, NOT native node type-stripping.

**Why:** `pillarEngines.ts` imports `DayMetrics` from `./types` in value
position (not `import type`). Node 24's built-in type-stripping leaves such
imports in place and then ESM fails ("does not provide an export named
'DayMetrics'") because the interface has no runtime export. The `tsx` (esbuild)
loader drops type-only imports, so it works.

**How to apply:** keep using the tsx loader for any TS test that imports
type-only symbols without `import type`. `tsx` is pinned in the workspace catalog.
