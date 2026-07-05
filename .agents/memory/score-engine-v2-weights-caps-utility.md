---
name: Score-Engine v2 weights, safety caps, cross-pillar rules & recommendation utility
description: Kap. 8-11 spec (pillar weights/reweighting, safety caps/penalties, cross-pillar rulebook, recommendation utility formula, guardrails) — read before touching @workspace/score-engine.
---

# Score-Engine v2 (Task #1046)

Base pillar weights (Kap. 8): Recover 30% / Move 25% / Fuel 25% / Mind 20%
(`BASE_PILLAR_WEIGHTS` in `lib/score-engine/src/scoreEngine.ts`). Never hardcode
these elsewhere — every `PillarResult.weight` is filled in by `computeScore`
AFTER `dynamicPillarWeights` reweights confidence < 0.4 pillars down (half
weight) and redistributes the freed share proportionally, so weights always
still sum to 1. Test fixtures that reference exact weight numbers (e.g. the
health-coach snapshot test) will silently drift if the base spec changes again
— grep for `0.35`/`0.15` style old-weight literals across `*.test.ts` when
changing `BASE_PILLAR_WEIGHTS`.

## Safety caps & penalties (Kap. 9.2) — `applySafetyCaps`
- Recover < 35 → `moveIntenseBlocked=true`; caps total at 70 IF the raw total
  would exceed 70 (`biologicalScoreCapped`/`cappedAt`).
- Recover < 45 AND ACWR > 1.3 → `recoverMovePenaltyApplied` (5-15pt, severity
  scaled) + `moveCapZone: "zone1_2"`.
- 7-day sleep debt > 300 min → `recoverPriorityBoost` (informational flag only,
  no score change).
To hit these in a fixture: z-scored metrics (hrv/restingHR) need history with
REAL variance — a uniform/repeated history gives std=0 → z always 0 regardless
of how extreme the day's value is. Use a history generator with `i % n`
variance when a test needs a genuine z-score.

## Cross-pillar rulebook (Kap. 10) — `crossPillarRules.ts`
Three pure rules (sleep+HRV+RHR→move-cap, deficit+load+mood→fuel-penalty,
low-move+high-stress→micro-workout), each Beobachtung→Hypothese→Effekt→
Empfehlung. Same z-score-needs-real-variance caveat applies to Rule 1.

## Recommendation utility (Kap. 11) — `recommendations.ts`
`utility.score = round(max(0, impact*urgency*feasibility*safety*confidence*
preferenceFit - friction) * 1000) / 1000`. Guardrails run as hard filters
BEFORE ranking; a driver with no `recommendedAction` entry in the internal
`actions`/`EFFORT_BY_METRIC` maps is silently dropped earlier and never even
reaches the guardrail — when adding a new guardrailed metric, always add its
`recommendedAction` too, or the guardrail branch is dead code (found this bug
for `calorie_consistency` — it had a guardrail check but no action, so the
"stressed/under-recovered suppresses aggressive deficit" guardrail was
unreachable until an action was added). Red-flag (recover<25 + rhrZ>2) always
ranks first and overrides self-optimization with `kind:"medical_referral"`.
No-spam: max 3 non-medical recs + at most 1 red-flag.

## Testing
Dedicated regression suite: `lib/score-engine/src/scoreEngineV2.test.ts` (node
--import tsx --test). The score-engine lib needed `"types": ["node"]` in its
tsconfig.json + `@types/node`/`tsx` devDependencies added to run `node:test`/
`node:assert` typed under `tsc --build` (libs didn't need this before it had
its own test file).
