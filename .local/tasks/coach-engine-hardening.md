# Coach Engine: Safety & Context Awareness

## What & Why
The deterministic Coach engine (`lib/coach.ts` + context in `lib/coachStream.ts`) is FoodLoop's safety-sensitive explanation layer. Two classes of gap exist: (1) it can drift into unsafe claims or pitch consent-gated products if fed them directly, with no regression tests guarding this; and (2) it is blind to context the rest of the app already computes — active trips, rehab phase transitions/gates, and a strong Life Score. This task hardens the engine and widens what it knows, **without ever changing or recomputing the Biological Score** — the Coach only explains.

## Done looks like
- **Claim safety is pinned (#27):** regression tests assert `explainProductRecommendation` output stays claim-free and routes any medical/red-flag wording in product copy to the safe reply; deterministic output is locked.
- **Consent-gated products are safe even if fed directly (#36):** `generateCoachResponse` and `explainProductRecommendation` refuse to explain/pitch a `ProductRecommendation` that requires a consent the user hasn't granted, even when the input list isn't pre-filtered. Covered by a test.
- **Trip-aware jetlag answers (#86):** when a trip is active, the Coach context includes the destination, direction, and the computed adjustments (sleep shift, light, caffeine window) from the travel plan, and a jetlag question cites them.
- **Life Score celebration (#99):** when all three supplementary sub-scores are ≥ 70, the default lever reply and/or daily summary adds a one-line positive acknowledgement.
- **Rehab phase-change awareness (#113):** context tracks the last-seen rehab phase per case (persisted); when the phase advanced, the Coach can answer "what changes now?" with the new phase's focus.
- **Rehab gate reason (#115):** when the user is time-eligible for a higher phase but held back (`gated: true`), the Coach surfaces the specific `gateReason` ("Symmetrie < 80 %").
- **Safety term lists are single-sourced (#145):** the red-flag and medical-flag term arrays are exported from the engine (or a shared constants file) and the tests import them directly, so adding a term can never silently bypass coverage.
- All new tests run under the existing `node --import tsx --test` runner; `pnpm --filter @workspace/health-coach run typecheck` passes.

## Out of scope
- Any change to the score formula or `computeScore`.
- UI surfaces (deep-links, Today cards, role badges) — handled in the Coach UI task.
- LLM/streaming transport changes — the deterministic generator is the surface here.

## Steps
1. **Single-source the safety term lists (#145)** — export the red-flag / medical-flag arrays from the engine and have `coach.test.ts` import them so the mirrored copies can't diverge.
2. **Pin claim safety + consent-gated guard (#27, #36)** — add a consent check inside the product explanation/response path so a product requiring an ungranted consent is never explained or pitched; add regression tests asserting claim-free, deterministic, safe-routed output even when fed flagged or gated products directly.
3. **Trip context for jetlag (#86)** — extend the Coach context builder to include the active trip's destination/direction/adjustments from the existing travel plan engine, and make the jetlag answer cite them.
4. **Rehab awareness: phase change + gate (#113, #115)** — track last-seen phase per case in context (persisted), and surface both a phase-transition answer and the `gateReason` when the user is gated.
5. **Life Score celebration (#99)** — when all three sub-scores are ≥ 70, append a one-line positive note to the lever reply / daily summary.

## Relevant files
- `artifacts/health-coach/lib/coach.ts`
- `artifacts/health-coach/lib/coach.test.ts`
- `artifacts/health-coach/lib/coachStream.ts`
- `artifacts/health-coach/lib/rehabEngine.ts`
- `artifacts/health-coach/lib/lifeScore.ts`
- `artifacts/health-coach/lib/pillarEngines.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
