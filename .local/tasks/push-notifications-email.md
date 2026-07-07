# Push Notifications & Transactional Email

## What & Why
FoodLoop only shows reminders when the user is actively in the app. There are no automatic daily push notifications, tapping a push doesn't route to the right screen, users have no in-app toggle for FoodLoop emails, and a failed transactional email disappears silently.

## Done looks like
- **Automatic daily reminders (#130):** a scheduled local push notification is sent each morning (default 08:00, user-configurable) summarising the day's top plan action; uses expo-notifications; no server round-trip required; respects the user's notification consent.
- **Push deep-links (#131, if still open):** tapping any FoodLoop push notification opens the correct in-app screen (Today, Pillar, Coach, Rehab) via expo-router deep-link; notification payload carries a `route` field; tested with an automated integration test.
- **Email preferences toggle (#133):** Profile → Einstellungen shows a "FoodLoop E-Mails" toggle that writes to the consent block controlling transactional email (uses the existing consent system); the Resend mailer respects this flag before sending.
- **Failed email retry & logging (#134):** the api-server mailer wraps every send in a try/catch; on failure it logs the error (structured, using `req.log`) and enqueues a single retry after 60 s; if the retry also fails, a `mail_failure` entry is written to the audit log; never silently swallowed.
- `pnpm --filter @workspace/health-coach run typecheck` and `pnpm --filter @workspace/api-server run typecheck` pass.

## Out of scope
- Server-side push (APNs/FCM via a backend) — local expo-notifications only for now.
- Marketing emails (transactional only).

## Steps
1. **Daily local push notification (#130)** — schedule a repeating morning notification via expo-notifications on first consent; payload includes the day's top plan action; cancels and reschedules when the user changes the time in settings.
2. **Push deep-link routing (#131)** — add a `route` field to notification payloads; wire the notification response listener in the root layout to `router.push(route)`; integration test confirms routing.
3. **Email toggle in Profile (#133)** — add the email consent toggle to Profile → Einstellungen; wire to the existing consent update path; mailer checks flag before sending.
4. **Mailer retry + audit log (#134)** — wrap Resend send calls in try/catch with a 60 s retry; log failures structurally; write a `mail_failure` row to the audit log on double failure.

## Relevant files
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/lib/types.ts`
- `artifacts/api-server/src/lib/`
