---
name: Connect feed scopes & ranking
description: How GET /community/feed's scope param and ranking pipeline are structured, replacing the old tab=foryou|following param.
---

`GET /community/feed` takes `scope=friends|for-you|creators|challenges`
(default `for-you`), not the older `tab=foryou|following` param. Each scope
builds its own candidate-row query (friends: author in self+friendIds;
creators: author isVerified; challenges: challengeId set; for-you: global),
always excluding hidden posts and applying the Connect visibility hard rule
after fetching.

Ranking pulls a wider pool than the page (`min(200, limit*4)`), then ranks
the visible rows with the pure `rankConnectFeedItems`/`ConnectFeedRankable`/
`ConnectFeedRankingContext` from `connectFeedRanking.ts`, then slices to
`limit`. Ranking context (`buildFeedRankingContext`) derives
weakestPillar/mainLimiterPillar/mainOpportunityPillar/recoveryStressed from
the viewer's latest score summary via `../lib/health/score` — this pulls in
`dailyHealthSummaryTable`, so any DB mock for `community.ts` route tests must
also stub that table export or `latestSummaryDate` throws
"No dailyHealthSummaryTable export defined on mock".

**Why:** scope-based feed replaces the old binary for-you/following split so
Connect can support creator and challenge feeds without new endpoints, and
ranking (not raw recency) determines final order within each scope.

**How to apply:** when adding a new scope or ranking signal, update both
`openapi.yaml`'s `/community/feed` `scope` enum and the `CONNECT_FEED_SCOPES`
const in `community.ts` together, and extend the DB mock's table list in
`community.test.ts` if the ranking context needs new source tables.
