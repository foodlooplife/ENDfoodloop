---
name: Queue-based DB mock dequeue order in Promise.all
description: Why chain-terminal method choice (.limit()/.groupBy() vs bare .where()) changes dequeue order inside a Promise.all in the queue-based db mock pattern used by *.test.ts route tests.
---

The queue-based thenable-chain DB mock pattern (`resultQueue` + `dequeue()` on
`.limit()`/`.groupBy()`/`.returning()`/chain `.then()`) does not dequeue
results in array-literal order when several queries are combined inside a
single `Promise.all([...])`.

Chains whose terminal call is `.limit()`, `.groupBy()`, or `.returning()`
dequeue **synchronously**, at the moment that method is invoked — which
happens during the synchronous construction of the `Promise.all` argument
array, before any `await`. Chains that end in a bare `.where()` (relying on
the chain object's own `.then()` to be thenable) only dequeue **later**, when
`Promise.all` internally wraps each element via `Promise.resolve(value).then()`
— which for a foreign thenable is deferred to a microtask, executing only
*after* the synchronous construction phase completes.

**Why:** this was invisible for many tests because most enqueued values were
empty arrays (order-insensitive), but it produced silent wrong-field bugs
(e.g. `viewerLiked` reading the `latestSummaryDate` slot) as soon as two
same-shaped-but-different-valued queries mixed sync-dequeuing (groupBy/limit)
and async-dequeuing (bare `.where()`) chains in the same `Promise.all`.

**How to apply:** when writing/updating `enqueueResults(...)` call order for a
route with a mixed `Promise.all([...])` of DB queries, group by dequeue
timing, not by source-code array position: list all `.limit()`/`.groupBy()`/
`.returning()`-terminated queries first (in their array order), THEN all
bare-`.where()`-terminated ones (in their array order). Verify empirically
with a temporary `console.error` in `req.log.error` if a field ends up
empty/wrong despite the "obvious" enqueue order looking correct.
