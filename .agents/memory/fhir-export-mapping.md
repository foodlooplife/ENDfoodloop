---
name: FHIR export mapping
description: FHIR is export/interoperability-only for FoodLoop, never the internal model; conventions for the mapping layer.
---

FHIR is a **pure export format**, not FoodLoop's internal data model. The canonical DB rows (users/dailyHealthSummary/scores/recommendations) stay the source of truth; mapping is one-directional Canonical → FHIR-nahe JSON, never the reverse, and never re-derives values (score comes through as-is).

**Why:** the product doc calls for FHIR only as an interoperability/export standard (no FHIR server, no search API, no `$everything`, no SMART-on-FHIR). Building a real FHIR store would be over-scope and risks becoming a second source of truth.

**How to apply:**
- Mapping lives in `artifacts/api-server/src/lib/fhirMapping.ts` — pure functions only, no DB/HTTP access.
- Identity (`Patient`) and health/recommendation data (`Observation`/`ServiceRequest`) are mapped by strictly separate functions; only the `Patient` mapper ever touches name/DOB/gender. Everything else takes a pseudonymous `Patient/{userId}` reference.
- Recommendations map to `ServiceRequest` with `intent: "proposal"`, never `CarePlan`/`Procedure` with clinical intent — they're coaching suggestions, not medical orders. No implied diagnoses anywhere in the export.
- `GET /privacy/export?format=fhir` returns the FHIR Bundle instead of the existing `PrivacyExport` JSON (query param, default `json`, existing shape untouched). OpenAPI response is `oneOf: [PrivacyExport, FhirBundle]`; the `FhirBundle` schema is intentionally loose (`additionalProperties: true` on resources) since full FHIR schema validation is out of scope.
- **Orval gotcha:** `additionalProperties: true` in the OpenAPI spec only reaches the generated *TypeScript type* (`[key: string]: unknown`), not the generated *runtime zod schema* — the zod object still only declares the named keys and silently strips everything else on `.parse()`. Any loosely-typed/passthrough response must validate at runtime with a hand-written `z.object({...}).passthrough()` colocated with the producing code, not the orval-generated schema.
- There's no dedicated "workout session" table — activity data (steps/active energy/workouts/exercise minutes/training load) comes from `daily_health_summary`'s aggregate fields, mapped as `category: activity` Observations.
- Route-level test gotcha: Drizzle `date()` columns return plain `"YYYY-MM-DD"` strings at runtime (not JS `Date`), which is what `toIsoDate()` expects; fake-db integration tests must seed date fields as strings or the FHIR mapping throws.
- The `format` query param on `/privacy/export` must be validated with `safeParse` (400 `invalid_query` on failure), not `parse` — an uncaught Zod throw here surfaces as an unhandled 500 instead of a clean client error.
