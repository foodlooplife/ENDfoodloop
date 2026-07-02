---
name: Stale composite-lib build output causes phantom typecheck errors
description: A leaf artifact's tsc project-reference to a composite lib can consult stale dist/*.d.ts instead of current source, reporting a missing field/property that already exists in the lib's source.
---

Leaf packages (e.g. artifacts/*) that declare a `references` entry to a
composite lib (e.g. `lib/api-client-react`) in their `tsconfig.json` are
type-checked against that lib's **built declaration output**
(`dist/*.d.ts`), not its live `.ts` source — even though the package's
`exports` field points at `src/index.ts` for runtime resolution.

If the lib's source changes (e.g. a new field is added to a generated
OpenAPI type) but the lib hasn't been rebuilt, `tsc -p tsconfig.json
--noEmit` in the leaf package will report "Property X does not exist on
type Y" even though grepping the source shows the field is present.

**Why:** TS project references redirect type resolution to the referenced
project's emitted declarations for performance; without `tsc --build`
those declarations go stale silently (no error, just wrong types).

**How to apply:** Before trusting a "field doesn't exist" / "property
missing" typecheck error that looks wrong when you can see the field in
source, run `pnpm run typecheck:libs` (`tsc --build` for composite libs)
to refresh dist output, then re-run the failing package's typecheck. Do
this before editing any type definitions to "fix" an error that may not
be real.
