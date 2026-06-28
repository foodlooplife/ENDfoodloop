---
name: Coach roles & proactive entries
description: How FoodLoop's AI Coach personas and day-accompanying guidance stay deterministic and safe
---

# Coach roles & proactive guidance

`lib/coach.ts` defines selectable Coach personas (`COACH_ROLES`, default `"balanced"`)
and a proactive engine (`coachContextEntry` + `pickContextKind`).

**Rules that must hold:**
- The role NEVER changes the score or invents metrics — it only re-weights which
  negative driver/lever leads (focus pillar first, stable sort) and prepends a
  `focusLine`. Balanced = no decoration (keeps old call sites identical).
- The safety layer runs in every role. Body/age-focused roles (rehab, longevity)
  ADD `extraMedicalFlags` to the medical net — they can only widen it, never bypass.
- Proactive entries are derived purely from existing score/pillar/driver data and
  chosen deterministically from the clock (hour + weekday); no real LLM, offline-safe.

**Why:** task required roles + proactive day guidance while keeping the Coach's
deterministic/safe contract intact.

**How to apply:** `generateCoachResponse(..., roleId?)` is backward-compatible (5th
optional arg). Switching role clears the conversation (`setCoachRole` in context) so
the new persona's entry re-renders. Persisted via `coachRole` in FoodLoopContext.
