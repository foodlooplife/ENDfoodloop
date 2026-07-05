---
name: Daily check-in history archiving
description: How FoodLoop keeps completed daily check-ins visible in the Mind-Verlauf after the day rolls over.
---

# Daily check-in history archiving

`checkin` in `FoodLoopContext` is a single date-scoped slot (`DailyCheckin | null`) that only applies to the score while `checkin.date === today.date` — by design, it "expires" for scoring the moment the day rolls over. That is correct for score inputs, but a UI history list must not silently lose the entry.

**Pattern:** add a second, append-only list (`checkinHistory: DailyCheckin[]`) that a rollover effect moves stale entries into once, deduped by date. All three places that used to just null out a stale date-scoped value on mismatch (the live rollover effect, initial-hydrate, and cloud-sync-merge) needed the same "archive, don't discard" treatment — a single spot is not enough, because the same staleness check happens at three different points in the app lifecycle (running, cold start, sync).

**Why:** the original design intentionally treated `checkin` as scoring-ephemeral (`hist ends with today` contract elsewhere in the codebase reinforces "today-scoped state auto-expires"), but users expect completed check-ins to remain in their history permanently — the ephemeral-for-scoring and permanent-for-display requirements are not the same thing and need separate state.

**How to apply:** any time a "today's X" date-scoped context field needs to become visible in a history/chronicle view after the day changes — introduce a parallel `*History` list, archive on all date-mismatch check sites (live effect + both hydrate paths), dedupe by date, never mutate score computation.
