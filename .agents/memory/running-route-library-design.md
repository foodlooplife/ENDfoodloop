---
name: Running route library & live-tracking redesign
description: How curated running routes, friend "route history", and turn cues are synthesized without a real backend/nav service
---

FoodLoop's Move-pillar running module (`app/run/active.tsx`) has a 4-phase flow: `select` (curated route library or free-run) → `start` → `live` → `post`. The curated routes and everything derived from them are pure client-side data, not a real routing/maps integration:

- Route geometry (`lib/data/runningRoutes.ts`) is hand-authored illustrative lat/lng loops near real DACH cities — not a real street trace, not from a directions API. It only needs to render plausibly on the monochrome static-map overlay and support per-km waypoint cues.
- "N Läufer haben diese Strecke absolviert" counts and "friends who ran this route" (with a synthesized historical best time) are deterministic seeded-RNG derivations (`lib/runningRoutes.ts`, same mulberry32-style convention as `moveEngine.ts`/`runningEngine.ts`), keyed on route id (+ friend id). Never persisted, never real multiplayer/live-concurrent data — explicitly framed as "historical", not live.
- The live-tracking turn/direction cue is computed purely from the route's own km-tagged `waypoints` array (nearest upcoming `atKm`) — no bearing/compass math, no external turn-by-turn service.
- `RunActivity.routeId` is optional and only set when a curated route (not free-run) was chosen; the post-run per-km waypoint strip looks up cues from the route's own waypoints array, never re-fetches or recomputes geometry.

**Why:** the task explicitly excluded real multiplayer, real turn-by-turn nav, and new backend routes — everything had to be believable UI dressing on top of the existing deterministic-engine philosophy.

**How to apply:** if extending routes (new cities, longer routes, etc.), keep this pattern — hand-authored path + waypoints, seeded derived social-proof, no live network calls. Don't wire this into a real maps/directions API without discussing scope with the user first.
