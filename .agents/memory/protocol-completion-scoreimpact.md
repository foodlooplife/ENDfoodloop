---
name: Protocol completion → score impact (avoid double-count)
description: How completed library/player protocols feed the Biological Score without double-counting their same-day raw-metric effect.
---

A completed `PillarProtocolCompletion` affects the score through TWO independent
paths, and they must not overlap on the same day:

1. **Raw-metric feedback loop** (`FoodLoopContext` `today` derivation): a
   completion whose `date === today.date` applies its `effect` to today's raw
   inputs, so the score recomputes immediately.
2. **`scoreImpact` (`computeImpactSummary`) carryover**: a small per-pillar
   nudge (CompletedProtocol).

**Rule:** in `scoreImpact`, only feed protocol completions with `date < todayDate`.

**Why:** today's effect already lands via path 1. Including today's completions
in path 2 as well would double-count them. Feeding only past-dated completions
gives a genuine "next-morning" carryover with no overlap.

**How to apply:** Recover protocols are the important case — their effects
(`breathworkDone`, `mobilityMinutes`) move Mind/Move raw metrics, not Recover.
So within a single demo session a completed recover protocol shows little/no
immediate Recover change; the tangible Recover nudge appears the next day via the
carryover, and the UI surfaces the modeled expectation via
`protocolEffectEstimate` (deterministic next-morning HRV/Recover estimate).
This is physiologically honest: recovery shows up the morning after.
