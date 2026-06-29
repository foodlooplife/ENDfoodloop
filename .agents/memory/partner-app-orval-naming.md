---
name: Partner application orval naming collision
description: OpenAPI component schemas named `*Body` collide with orval-generated `{operationId}Body` Zod names, causing TS2308 duplicate export errors.
---

## Rule
Never name OpenAPI component schemas with the suffix `Body` when they are referenced as request bodies.
Orval auto-generates a Zod value named `{operationId}Body` for each operation's request body.
If the schema component is also named `{operationId}Body`, both `generated/api.ts` (Zod value) and `generated/types/` (TS interface) export the same name → TS2308.

**Why:** Orval generates two outputs: Zod validators in `api.ts` (named from operationId) and TypeScript interfaces in `types/` (named from component schema). If component schema name = orval's auto-generated Zod name, both barrel-export the same identifier.

**How to apply:** Name request-body component schemas with suffix `Input` or `Request` (not `Body`):
- `ApprovePartnerInput` not `ApprovePartnerApplicationBody`
- `RejectPartnerInput` not `RejectPartnerApplicationBody`
- `SubmitPartnerInput` not `SubmitPartnerApplicationBody`

The Zod validation imports in the server route still use the auto-generated name (`ApprovePartnerApplicationBody`, from `@workspace/api-zod`), not the component schema name.

Existing schemas like `SetFeatureFlagBody` work because the component was named `SetFeatureFlagRequest` (different from the Zod-generated `SetFeatureFlagBody`).

## Fix when the collision already exists in generated files

If the collision already happened (orval already generated duplicates), the quickest fix that doesn't require renaming all OpenAPI schemas is: **remove the conflicting `export * from './...'` lines from `lib/api-zod/src/generated/types/index.ts`** for the five colliding body-type files. The Zod-schema `const` in `api.ts` serves as both the runtime validator and the TypeScript type, so the TypeScript-only duplicate export from `types/` is redundant and only causes TS2308. After removal, `pnpm run typecheck:libs` must pass before any leaf typechecks.
