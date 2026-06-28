---
name: Pillar viz uses shared corridor language
description: All FoodLoop pillar detail charts use the shared components/viz.tsx Whoop-style corridor/band components, not the older parts.tsx primitives.
---

# Pillar detail screens share the viz.tsx corridor language

The four pillar detail screens (`app/pillar/[key].tsx`) render trends/targets with the
shared monochrome components in `components/viz.tsx`:

- `MetricCorridor(data, unit?, domain?, precision?, caption?)` — generalized baseline
  corridor (mean±MAD band, dashed mean, trend line, today marker). Unit-aware and NOT
  clamped to 0–100 (pass `domain` to fix the axis, e.g. `[1,5]` for Mind ratings,
  `[0,100]` for normalized/overload). Used for HRV(ms), resting HR(bpm), training load,
  weight(kg), mental load, and 1–5 mood/stress/focus trends.
- `ZoneScale(min, max, rows)` — horizontal range bars on one shared axis (HR zones).
- `TargetBand(label, valueText, pct, goodFrom?, goodTo?, scaleMax?)` — Soll/Ist as a
  band with a target corridor + marker. Used for Fuel macros AND micronutrients.

**Why:** The Today/Score task established this corridor/band language; the pillars were
brought in line so the whole app reads consistently. Don't reintroduce the older
`Sparkline`/`BarSeries`/`RdaBar`/`ProgressBar` "calorie-counter" optics on the pillar
screens — those were deliberately replaced.

**How to apply:** When adding a new pillar trend or target readout, reach for the
viz.tsx components above. `BaselineTrend`/`BandedArc`/`BandedBar` in viz.tsx stay
reserved for the score-0–100 hero surfaces (Today/Score-Detail). All viz components are
deterministic (render only given numbers), strictly grayscale, reduced-motion aware, and
derive SVG ids from `React.useId()`.
