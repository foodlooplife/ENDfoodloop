---
name: Life Score composition
description: How the FoodLoop Life Score wraps the Biological Score with 3 supplementary sub-scores, and the rules that keep them consistent.
---

# FoodLoop Life Score composition

The "Life Score" (lib/lifeScore.ts) is a composite that frames the big 0–100 value on
Today / Score-Detail. It wraps the existing Biological Score (4 scientific pillars from
scoreEngine.ts) and adds three supplementary, equally deterministic sub-scores:
Consistency, Social, Lifestyle.

**The rule:** scientific pillars stay DOMINANT. They carry 80 % of the Life Score
(`PILLAR_SHARE = 0.8`, preserving their internal 35/25/25/15 relative weighting); the
three sub-scores share the remaining 20 % (consistency 8 %, lifestyle 7 %, social 5 %).
All 7 component weights sum to 1.0 (`LIFE_COMPONENT_WEIGHTS`). No single sub-score may
outweigh the smallest pillar (Mind, 12 %) — a test guards this.

**Why:** the Biological Score is the product's credibility anchor and must not be
diluted by softer engagement signals. The sub-scores are *complementary nudges*, not
co-equal drivers.

**How to apply:**
- `computeScore`/`ScoreResult` were left untouched for backward compat — the Life Score
  is a separate layer (`computeLifeScore(bio, history, signals)`), so all existing
  pillar/score tests stay green.
- All sub-scores derive ONLY from existing demo data (history metrics + engagement
  state), never invented metrics. Consistency from goalAdherence/breathwork/steps +
  streaks; Lifestyle from sleepConsistency/mealTimingScore/sleepEfficiency/mobility;
  Social from joined groups/buddies/challenges/events/kudos/bookings + ambient
  community reach (`communityReachOf(demoGroups)`).
- History contract still holds: `history` includes today as last element; sub-score
  engines use trailing windows and backward-walking streaks, never re-append today.
- In `buildLifeScoreSeries`, runtime engagement (social participation, today's
  check-in/actions) applies ONLY to the final day; historical days use the ambient
  community baseline since per-day engagement isn't tracked.
