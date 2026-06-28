---
name: mockup-sandbox typecheck failure is pre-existing
description: pnpm run typecheck fails in artifacts/mockup-sandbox with React 19 type conflicts unrelated to backend/lib work
---

`pnpm run typecheck` (full workspace) fails inside `artifacts/mockup-sandbox`
(e.g. `src/components/ui/calendar.tsx`, `spinner.tsx`) with errors like
"Two different types with this name exist, but they are unrelated" and
`VoidOrUndefinedOnly` / `--radix-${string}` CSSProperties mismatches.

**Why:** Duplicate/incompatible `@types/react@19` resolutions for the Radix/react-day-picker
UI components in the design sandbox. It is unrelated to `lib/*` or `artifacts/api-server` work.

**How to apply:** When validating db / api-spec / api-server changes, don't treat this as your
regression. Verify your surface with `pnpm run typecheck:libs` and
`pnpm --filter @workspace/api-server run typecheck` instead, and confirm via
`git status` that you didn't touch any mockup-sandbox files.
