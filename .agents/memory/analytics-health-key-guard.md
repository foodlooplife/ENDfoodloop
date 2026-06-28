---
name: Analytics health-key compile guard
description: How FoodLoop blocks health-sounding analytics event props at compile time
---
The runtime `sanitizeProps` denylist in `artifacts/health-coach/lib/analytics.ts` only runs at send time, so a developer could declare `{ recoveryScore: number }` on an event and rely on silent runtime drop. A type-level guard now rejects this at compile time.

**Design**
- `HEALTH_KEY_DENYLIST` is `as const` so `HealthDenyWord = (typeof ...)[number]` is a literal union.
- `IsHealthKey<K>` = `Lowercase<K> extends \`${string}${HealthDenyWord}${string}\``. Using `Lowercase<>` gives the same case-insensitive substring semantics as the runtime scrubber; template-literal unions distribute so any denyword as a substring matches.
- `HealthKeysOf<T>` / `NoHealthKeys<T>` are exported utilities; a non-exported `OffendingAnalyticsKeys` collects health keys across the whole map and an `extends never` assertion alias forces `error TS2344` naming the offending key.

**Why:** belt-and-suspenders — runtime scrub stays, but review-time mistakes now fail typecheck (which includes `**/*.ts`, so `@ts-expect-error` type-tests in `analytics.test.ts` are validated too).

**Gotcha:** the guard checks property keys (`keyof AnalyticsEventMap[E]`), NOT event names — event names like `score_viewed`/`recovery_mode_activated` legitimately contain denywords and must not be flagged.

**Gotcha:** `pillar` and `metric` are both denywords. Innocuous-sounding analytics props named `pillar`/`metric` fail typecheck — name them `topic`/`highlight` etc. instead. When adding any new `AnalyticsEventMap` event, also add a sample row to the `catalogSamples` map in `analytics.test.ts` or its exhaustiveness check (TS2741) fails.
