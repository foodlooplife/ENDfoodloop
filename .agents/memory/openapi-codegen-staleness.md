---
name: Generated API client can silently lag the OpenAPI spec
description: openapi.yaml + server + frontend usage can already be "correct" while lib/api-client-react's generated types are stale, causing TS2339 errors that look like missing feature work.
---

Source code (route handler, `shape()`, `openapi.yaml` schema, and the consuming `.tsx`) can all already reference a response field correctly, yet the leaf artifact still fails typecheck with `Property 'x' does not exist on type '...Item'`. Before assuming the feature is unimplemented and writing new plumbing, check whether `lib/api-client-react/src/generated/api.schemas.ts` actually contains the field.

**Why:** the generated client is a build artifact of `pnpm --filter @workspace/api-spec run codegen`; if that command wasn't re-run after the spec changed, the generated types lag behind even though every hand-written file is consistent and correct.

**How to apply:** when a "missing field" bug report doesn't match what you see in the route/schema/component source, grep the generated file for the field name first. If absent, just re-run codegen (`pnpm --filter @workspace/api-spec run codegen`, which also runs `typecheck:libs`) instead of touching route/schema/component code that is already right.
