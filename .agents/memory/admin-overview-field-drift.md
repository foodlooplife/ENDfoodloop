---
name: Admin overview response/field-name drift
description: Why admin-dashboard KPI/badge pages must use the generated orval response type directly, not a hand-written local type alias.
---

`artifacts/admin-dashboard/src/pages/overview.tsx` and `admin.tsx` declared their own local TypeScript type (or cast) describing the `/api/admin/overview` response shape as nested objects (`ov.moderation.open`, `ov.partnerApplications.pending`, etc.). The real, generated `GetAdminOverviewResponse` (from `@workspace/api-zod` via orval codegen off `lib/api-spec/openapi.yaml`) is flat (`moderationOpen`, `privacyOpen`, `partnerApplicationsPending`, `usersTotal`, ...). Because the local type was hand-rolled instead of inferred from the generated hook, this mismatch type-checked cleanly and every affected KPI card / sidebar badge silently rendered `0` — no error, no crash, just permanently wrong data.

**Why:** whenever a page casts/redeclares a response shape instead of letting TS infer it from the orval-generated hook return type, drift between the OpenAPI spec and the frontend goes undetected by typecheck.

**How to apply:** for any orval-backed admin/dashboard page, destructure `data` directly from the generated hook and use its inferred type (or import the exact generated `Get...Response` type) — never write a parallel manual type for the same endpoint. If you must reshape, do it right after destructuring, not via a `data as CustomType` cast against a different shape.
