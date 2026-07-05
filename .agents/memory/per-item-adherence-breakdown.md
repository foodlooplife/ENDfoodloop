---
name: Per-item adherence breakdown pattern
description: How to break a stack-wide adherence corridor down per individual item (e.g. per supplement) without new metrics.
---

# Per-item adherence breakdown (e.g. supplements)

When a feature needs to show which individual item in a user-defined stack
(e.g. `CustomSupplement[]`) is regularly skipped, derive it purely from
existing intake history — do not add a new metric or persist anything new.

Key rules:
- Judge each item only over the days it existed in the stack (`addedAt`
  onward). Days before it was added must never count against it.
- Honor `aliases` so a rename never resets an item's history to 0 — match
  intake `label` against `name` OR any alias.
- Sort worst-first (ascending adherence %) when the goal is "what do I skip",
  so the least-adhered item surfaces first.
- Render with the existing `ZoneScale` viz component (`lo: 0, hi: pct` per
  row on a shared 0–100 scale) rather than inventing a new chart — keeps the
  monochrome pillar-viz-corridor language consistent (see
  `pillar-viz-language.md`).

**Why:** Mirrors the stack-wide `customSupplementAdherence` contract
(daily-reset, alias-safe) one level down to per-item granularity, so both
stay consistent and neither needs new persisted state.
