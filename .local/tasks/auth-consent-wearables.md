# Auth, Consent, Wearable Connection & Role Screens

## What & Why
Several critical access-control surfaces are incomplete: signed-in users can't connect wearables from within the app, sensitive features aren't blocked until the required consent is given, the role-specific screens for coaches/partners/admins don't exist, and the full sign-in / SSO / logout flow has never been tested end-to-end. Wearable data deletion also has no test confirming the score rolls back correctly.

## Done looks like
- **End-to-end auth test (#118):** sign-in with email, Google SSO, and sign-out are tested in an automated flow (Playwright / testing skill against the running app); the test confirms the auth gate unlocks the correct screens and logout clears session state.
- **Consent gate on sensitive features (#124):** features that require a specific consent block (AI processing, partner-data sharing, health details) check the user's current consent state at render time and show a locked/prompt state instead of content when consent is missing; the gate uses the existing `featureAccess` module.
- **Wearable connection from app (#125):** signed-in users see a "Gerät verbinden" flow (Oura, WHOOP, Apple Health) from the Profile tab; the flow uses the existing `/api/wearable-connect` endpoint and writes the connected state to context; reconnect prompt appears for expired tokens (409 mapping per the wearable-token-refresh memory).
- **Role-specific screens (#116):** the Profile tab routes to a role-appropriate home (user / health-coach / partner / admin) based on the Clerk user role from `/api/me`; each role screen surfaces its primary action (coaches: client list; partners: dashboard link; admins: admin dashboard link); role-unaware users see the default user profile.
- **Consent & deletion regression tests (#126):** tests assert that required consents can't be revoked, that new default consent blocks are merged on hydration (not silently missing), and that user deletion cascade-removes the audit log.
- **Wearable data deletion score rollback (#246):** a test confirms that deleting a wearable's historical data removes the corresponding `daily_health_summary` rows and that re-computing the score on the affected dates returns to the neutral baseline.
- **Multi-day wearable backfill (#247):** a test feeds a 7-day backfill through the server score pipeline and asserts that every day receives a correctly-scored `DayMetrics` (no day skipped, no off-by-one in date indexing).
- `pnpm --filter @workspace/health-coach run typecheck` and `pnpm --filter @workspace/api-server run typecheck` pass.

## Out of scope
- Building new wearable provider integrations beyond existing OAuth flows.
- Admin dashboard content (separate artifact).
- GDPR data-export download UI (consent gating only).

## Steps
1. **Role-based profile routing (#116)** — read role from context (`/api/me`); render the appropriate profile variant; add coach/partner/admin action CTAs.
2. **Consent gate on sensitive screens (#124)** — wrap consent-required screens/components in a `ConsentGate` that reads `featureAccess` and shows a locked state with an "Einwilligung geben" prompt when consent is missing.
3. **Wearable connection flow (#125)** — build the "Gerät verbinden" UI in Profile; wire to existing `/api/wearable-connect`; handle `connection_expired` 409 with a reconnect prompt; show connection status badges.
4. **End-to-end auth test (#118)** — automated test covering email sign-in, Google SSO, protected screen access, and logout using the testing/Playwright skill.
5. **Consent, deletion & wearable regression tests (#126, #246, #247)** — consent hydration merge test, required-consent revoke rejection, user deletion cascade, wearable score rollback, and multi-day backfill scoring tests (node test runner for app, vitest for api-server).

## Relevant files
- `artifacts/health-coach/lib/featureAccess.ts`
- `artifacts/health-coach/lib/featureAccess.test.ts`
- `artifacts/health-coach/lib/consentIsolation.test.ts`
- `artifacts/health-coach/context/FoodLoopContext.tsx`
- `artifacts/health-coach/app/(tabs)/profile.tsx`
- `artifacts/api-server/src/routes/`
- `artifacts/api-server/src/lib/health/score.ts`
