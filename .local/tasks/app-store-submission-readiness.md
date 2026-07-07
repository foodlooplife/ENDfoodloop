# App Store Submission Readiness

## What & Why
Before FoodLoop can be submitted to TestFlight/App Store review, a few concrete code-level gaps from the `APP_STORE_LAUNCH.md` checklist need closing. The submit credentials in `eas.json` are already filled in and most privacy/compliance wiring exists, but the declared Support URL has no backing route, and the build number needs to be bumped for a fresh upload.

## Done looks like
- `https://foodloop.life/support` resolves to a real page (not a 404) that a reviewer or tester can read, matching the tone/language of the existing legal pages.
- `app.json` `ios.buildNumber` (and `version` if appropriate) is bumped so the next `eas build` produces a unique, uploadable build.
- A short written confirmation that the demo account (`demo@foodloop.life`) has a stable, working password wired via `EXPO_PUBLIC_DEMO_PASSWORD`, ready to hand to reviewers.
- All other items in `APP_STORE_LAUNCH.md` §4 are re-verified against current code (privacy manifest, encryption flag, legal URLs) and any newly-found gaps are called out.

## Out of scope
- Actually running `eas build` / `eas submit` (requires the developer's own Expo/Apple login, not something an agent can do).
- Filling in App Store Connect metadata, screenshots, or Privacy Nutrition Label answers in the Apple dashboard itself — those are manual dashboard steps, already documented in `APP_STORE_LAUNCH.md`.
- Any new feature work (e.g. IAP/subscriptions) — 1.0 has none, per §4g.

## Steps
1. **Add a real `/support` page** — Serve a simple German support page (contact info / FAQ / mailto link) at the URL declared in App Store Connect metadata, matching the existing legal-page pattern (`legalRouter` in the api-server) for consistency.
2. **Bump build number** — Increment `ios.buildNumber` in `app.json` (and `version`/`android.versionCode` if a new release is intended) so the next EAS upload is accepted by App Store Connect.
3. **Confirm demo credentials** — Verify `EXPO_PUBLIC_DEMO_PASSWORD` is set and the demo login flow works end-to-end; document the stable password location for App Review notes (do not hardcode or print the actual secret value in code/docs).
4. **Re-audit the pre-submission checklist** — Walk through `APP_STORE_LAUNCH.md` §4 line by line against current code (privacy manifest registration, `ITSAppUsesNonExemptEncryption`, legal URLs, account deletion cascade) and report/fix any remaining discrepancies found.

## Relevant files
- `artifacts/health-coach/APP_STORE_LAUNCH.md`
- `artifacts/health-coach/EAS_BUILD.md`
- `artifacts/health-coach/eas.json`
- `artifacts/health-coach/app.json`
- `artifacts/api-server/src/routes/legal.ts`
- `artifacts/health-coach/app/(auth)/index.tsx`
