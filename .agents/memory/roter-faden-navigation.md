---
name: Roter Faden navigation layer
description: Cross-app navigation/connective layer pattern — score-connection badges + CoreNavBar, and how daily-plan pointer cards are wired
---

FoodLoop has a dedicated connective-navigation layer (not part of score/pillar logic) built from two shared components: `ScoreConnectionBadge` (`{ pillar?, subScore?, text, neutral?, onPress? }`) and `CoreNavBar` (`{ variant?: "footer"|"inline", homeLabel? }`).

**Placement convention:**
- Every non-core/secondary screen gets a `ScoreConnectionBadge` right after its header/subtitle explaining which pillar/sub-score it affects, plus a `CoreNavBar` (footer variant) as the last element before the closing scroll/list container. For `FlatList` screens, put it in `ListFooterComponent` (guarded on non-empty data).
- Every core tab screen (Home, Twin, Discover/Community, Shop, Pillar detail) gets an **inline** `CoreNavBar` so the otherwise-hidden Coach/Pillars tabs stay reachable. For screens with multiple mutually-exclusive internal tabs/ScrollViews (e.g. Twin, Discover), place CoreNavBar **once** as a persistent sibling below the tab-switching content block — not duplicated per sub-tab.
- Settings-style utility screens only need the footer CoreNavBar (no badge — they don't affect score).

**Why:** keeps the "what does this affect + how do I get back" navigation logic decoupled from score/pillar/twin engines (task requirement: pure linking layer, zero engine changes), while still giving every screen a consistent way back to Home/Score/Pillar.

**How to apply:** when adding a new secondary screen or extra area (e.g. a new rehab/challenge/travel-style feature), reuse these two components with the same placement convention instead of inventing new nav UI. Home's daily-plan area also surfaces small pointer cards (e.g. active rehab case, most-recently-joined challenge) styled like existing plan cards, linking out to the full feature screen and naming the pillar they affect — this is how "extra areas" get referenced in score context without becoming part of the plan/score computation itself.
