---
name: Metabolism fingerprint (adaptive TDEE)
description: How FoodLoop's metabolismFingerprint engine measures TDEE from energy balance, and the date-delta slope rule.
---

# Metabolism fingerprint (adaptive TDEE)

`metabolismFingerprint(hist, goal)` in `artifacts/health-coach/lib/pillarEngines.ts` back-calculates real
daily energy expenditure (TDEE) from the energy-balance identity rather than a formula:
`TDEE = Ø intake − (body-weight slope × 7700 kcal/kg)`. It needs the optional `DayMetrics.weightKg`
series (seeded in `demoData`), requires ≥14 weight-logged days (else an "insufficient" state), is window-capped at 56 logged days, detects metabolic adaptation via early-vs-late-half TDEE, and is goal-aware for recommended intake. It never touches the Biological Score.

**Rule: compute the weight slope over real calendar-day positions, not array indices.**
**Why:** weigh-ins are not guaranteed contiguous. An index-based least-squares slope treats every logged
point as a 1-day step, so a gap (e.g. weighing every other day) doubles the apparent rate and badly
distorts TDEE and the adaptation %. A code review caught this. Use `slopeXY(dayNums, weights)` where
`dayNums = win.map(d => isoToDayNum(d.date))`, and derive `weightChangeKg` from the actual calendar span
(`lastDay − firstDay`), not `windowDays − 1`.
**How to apply:** any future weight/trend regression here (or similar trend engines) must key the slope on
parsed dates. Tests must include a sparse/gapped-log case, and test history helpers must emit VALID
sequential ISO dates (advance by `86_400_000` ms — `2026-05-32` style strings parse to NaN and silently
zero the slope).
