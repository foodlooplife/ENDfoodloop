---
name: Analytics & error monitoring (PostHog + Sentry)
description: How FoodLoop does consent-gated product analytics and crash monitoring, and the rules that keep it GDPR-safe.
---

# Product analytics & error monitoring

Both the Expo app and the api-server emit telemetry. The hard constraint
(master-prompt §9): **no health values ever leave in analytics/error payloads**,
and everything is consent-gated and inert without keys.

## Design rules to keep

- **No vendor SDKs.** App PostHog, app→server error bridge, server PostHog, and
  server Sentry are ALL plain `fetch` to HTTP endpoints. **Why:** `@sentry/node`
  pulls `@opentelemetry/api`, which makes drizzle-orm resolve a second peer
  variant (`drizzle-orm@0.45.2(@opentelemetry/api@...)`) — that breaks
  `@workspace/db` typing with "two different types named SQL / private property
  shouldInlineParams" errors in `src/routes/privacy.ts`. If you ever reintroduce
  an OTEL-carrying dep, expect this conflict; the fix is to drop it (or fully
  regenerate the lockfile so the orphaned `@opentelemetry/api` is pruned —
  `pnpm install --force` does NOT prune it; `rm pnpm-lock.yaml && pnpm install`
  does).
- **Everything is no-op without keys.** Missing `POSTHOG_API_KEY` /
  `EXPO_PUBLIC_POSTHOG_KEY` / `SENTRY_DSN` → silent skip, never throws. Dev and
  unconfigured deploys behave exactly as before.
- **Strict health denylist scrub** on every event/error before send (app
  `lib/analytics.ts` + `lib/clientTelemetry.ts`; server `src/lib/scrub.ts`).
  Events carry only structural/category fields (e.g. workout `category`, booking
  `category`, meal logged) — never scores, metrics, or raw health numbers.
- **Consent gating:** app analytics is tied to consent block **G** (machine type
  `anonymous_research`, default OFF) via a FoodLoopContext effect; server PostHog
  is gated by `hasConsent(userId, "anonymous_research")`. Sentry crash capture is
  operational error reporting (not behavioural analytics) so it is not blocked by
  the research consent, but it is still scrubbed.

## Where the pieces live

- App: `lib/analytics.ts` (typed event catalog + capture), `lib/clientTelemetry.ts`
  (global ErrorUtils handler + POST to `/telemetry/error`), wired in
  `app/_layout.tsx`; events fired from FoodLoopContext mutators + screen views.
- Server: `src/instrument.ts` (HTTP Sentry transport, parses DSN → store URL,
  `captureError`), `src/lib/scrub.ts`, `src/lib/analytics.ts`
  (`captureServerEvent`), `src/routes/telemetry.ts` (public POST, manual
  validation — **no zod**, it isn't an api-server dep). Final error middleware in
  `src/app.ts` calls `captureError`. `email_sent` fired on mail `status==="sent"`.

## Required secrets (all optional)

`POSTHOG_API_KEY`, `POSTHOG_HOST`, `SENTRY_DSN` (server); `EXPO_PUBLIC_POSTHOG_KEY`,
`EXPO_PUBLIC_POSTHOG_HOST` (app, wired from `$POSTHOG_API_KEY`/`$POSTHOG_HOST` in
the expo dev script + `scripts/build.js`).
