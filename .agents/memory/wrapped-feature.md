---
name: FoodLoop Wrapped (monthly/yearly)
description: Architecture & invariants of the Spotify-Wrapped pendant — deck engine, snapshot persistence, the sanctioned color exception, and how it stays deterministic.
---

# FoodLoop Wrapped

A Spotify-Wrapped pendant: per-period (month/year) summary deck of a CLOSED period.

## The one sanctioned color exception
Wrapped story cards are the ONLY place FoodLoop's strict-monochrome rule is broken.
Accent tokens live LOCALLY (the engine's accent palette + the viewer screen),
**never** in `constants/colors.ts`. Treat any move of a Wrapped accent into
`colors.ts` as a regression. (Same containment discipline as the Twin's blue
hologram.)

## Determinism is the core invariant
`buildWrapped` (`@workspace/wrapped`) is PURE and must stay so:
- Sorts its points internally → output is invariant to input order.
- Sets NO `generatedAt`; the persistence layer stamps the timestamp. The pure
  engine emitting a timestamp would make it non-deterministic.
- Headline = best in-period daily total; avg = rounded mean; deck is a fixed
  9-card shape (intro + 4 pillars + streak + community + rewards + summary).
**Why:** a closed period's numbers must never wobble between fetches/emails.
**How to apply:** never derive anything in the engine from Date.now/Math.random/
Set-iteration; keep new aggregates order-independent.

## Snapshot persistence is idempotent
GET `/wrapped/:periodKey` self-heals (build + upsert) on first fetch; replay must
NOT add a second row and must return identical numbers. Upsert keys on
`[userId, periodKey]` (`onConflictDoUpdate`). Consent gate: `health_metrics`
must be an explicit GRANTED row (default is NOT granted) or the route 403s
`consent_required`.

## Score is never recomputed
Wrapped reads existing `scores` rows; it visualizes, it does not recompute the
Biological Score. Out-of-period score rows must be excluded by the period filter.

## Testing
- Determinism: `node --import tsx --test` against `@workspace/wrapped` ONLY (no
  RN/db imports) — wired into api-server `test` script.
- Route idempotency: vitest+supertest with the in-memory fake-db harness (drizzle
  operators stubbed to descriptor objects; `onConflictDoUpdate` collapses rows).
  Mirror `health-import-pipeline.test.ts`.
