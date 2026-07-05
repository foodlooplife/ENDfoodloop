---
name: Cross-pillar signals UI must read localScore
description: Why any Today-screen cross-pillar signal UI sources from localScore, not the (server) score
---

Any UI that renders `crossPillarSignals` must read them from the **locally
computed** score, not the effective `score` that may come from the server.

**Why:** The server-score adapter (serverScoreToScoreResult / serverScoreAdapter)
does not carry cross-pillar signals — it hardcodes `crossPillarSignals: []`. On
Today, `score` prefers the server result when available, so binding a signals
card to `score.crossPillarSignals` shows nothing for server-score users, while
typecheck and bundle both pass (silent empty).

**How to apply:** Bind cross-pillar signal surfaces to `localScore.crossPillarSignals`
(always populated by computeScore). If server signals are ever needed, first add
them to the adapter mapping instead of recomputing.
