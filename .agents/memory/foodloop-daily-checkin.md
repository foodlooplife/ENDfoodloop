---
name: FoodLoop daily check-in semantics
description: How the subjective daily check-in feeds the score and why it must be date-gated.
---

# Daily check-in

The Daily Check-in is FoodLoop's daily engagement hook. `today` is derived in
`FoodLoopContext` from `baseHistory[last]` overridden by a persisted `checkin`
(subjective 1–5 inputs + breathwork). The Biological Score genuinely recomputes
from the override — the check-in is NOT a separate cosmetic field.

## Rule: gate the check-in by date
`DailyCheckin` carries a `date`. The override is applied (and restored on
hydration) only when `checkin.date === baseHistory[last].date`.

**Why:** without the date gate, a persisted check-in from a previous day keeps
overriding the new day's metrics indefinitely, breaking the "daily" model. Demo
dates come from `isoDay(offset)` which is relative to the real calendar, so the
base "today" date advances each real day and a stale check-in auto-expires.

**How to apply:** any code that reads or writes `checkin` must compare against
the current base today's date. `submitCheckin` attaches the date in context (the
screen never passes it). When seeding chip defaults from continuous wearable
metrics, round/clamp to discrete 1–5 so a chip is pre-selected and only integers
are submitted.
