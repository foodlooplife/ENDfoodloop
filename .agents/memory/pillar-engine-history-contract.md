---
name: Pillar engine history contract
description: How the FoodLoop pillar engines must treat the `history` array (today-inclusive) to avoid double-counting and off-by-one temporal bugs.
---

# Pillar engine history contract (FoodLoop / artifacts/health-coach)

`FoodLoopContext` derives `history` as `[...baseHistory.slice(0, -1), today]`. So the
**last element of `history` IS today**, not yesterday. Every engine in
`lib/pillarEngines.ts` is called with `(today, history)` where `history` is this array.

## The rule
- Engines treat `hist` as **inclusive of today** (today is `hist[hist.length - 1]`).
- Never re-append `day`/`today` to a window taken from `hist` — that double-counts today
  (skews ACWR / acute / chronic load, TSB, rolling stress averages, and anything derived
  from them like training calibration and injury/burnout risk).
- The prior day is `hist.length >= 2 ? hist[hist.length - 2] : day`, NOT `hist[hist.length - 1]`.
- Baselines that are **compared against today** (e.g. HRV z-score / fingerprint, cognitive
  HRV normalizer) must **exclude today**: use `(hist.length >= 2 ? hist.slice(0, -1) : hist).slice(-N)`.
  Trend windows (first-half vs second-half over a window) can keep today since they are not
  a self-comparison.

**Why:** an architect code review failed the first pass because engines assumed `hist`
ended at yesterday. Today was counted twice in load windows and read as "yesterday" in
sleep root-cause, producing subtly wrong but plausible numbers — the worst kind, because
typecheck and the bundle were both green and nothing crashed.

**How to apply:** any new pillar engine added to `lib/pillarEngines.ts` (or change to the
`history` memo in `context/FoodLoopContext.tsx`) must honor this contract. If you ever make
`history` end at yesterday instead, every engine's windowing must be revisited in lockstep.
