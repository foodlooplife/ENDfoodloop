---
name: OpenAPI response field stripping
description: Server response fields missing from the openapi.yaml schema are silently stripped by the Zod response parse.
---

The api-server validates responses with `<OperationId>Response.parse(rows)` from @workspace/api-zod. Zod object parsing strips unknown keys, so **any DB column returned by a route but missing from the corresponding `openapi.yaml` component schema is silently removed from the API response** — no runtime error, and the app's generated client type won't have the field either (TS2339 on access).

**Why:** `pendingProviderSwitch` was set in the DB and read by the app, but was missing from the `HealthConnection` schema — the server stripped it from `/api/health/connections` and the app typecheck broke once code accessed it on the generated type.

**How to apply:** When adding a column that a route should return, add it to the matching schema in `lib/api-spec/openapi.yaml` and run `pnpm --filter @workspace/api-spec run codegen` in the same change. If a client field is "always undefined" in production, check the spec schema first.
