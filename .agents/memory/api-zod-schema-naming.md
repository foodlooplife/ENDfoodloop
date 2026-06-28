---
name: api-zod schema naming
description: How @workspace/api-zod names generated Zod request/response schemas
---

The `@workspace/api-zod` package generates Zod schemas named by **operationId**,
not by the OpenAPI component-schema name. For an operation `registerPushToken`
with a `PushTokenInput` request body, the importable Zod value is
`RegisterPushTokenBody` (and `...Response`), NOT `PushTokenInput`.

`@workspace/api-client-react` (`api.schemas.ts`) only exports the component
schemas as **TypeScript interfaces** (`PushTokenInput`), which are types, not
runtime values — importing them for `.safeParse()` fails with TS2693.

**Why:** server route validation needs the runtime Zod object; picking the
component-schema name compiles as a type import but breaks at value position.
**How to apply:** in api-server routes, import `<OperationId>Body` /
`<OperationId>Response` from `@workspace/api-zod` for `safeParse`.
