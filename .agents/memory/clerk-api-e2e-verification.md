---
name: Authed API-level E2E via Clerk backend API
description: How to verify auth+consent-gated api-server routes with curl when the browser testing subagent is unreliable.
---

When the Playwright testing subagent can't reliably drive the Expo web UI (600s sandbox timeouts, notebook worker disconnects, tester tapping decoy CTAs), auth-gated server behavior can be verified directly:

1. Mint a real session: Clerk backend API (`api.clerk.com/v1`) with `CLERK_SECRET_KEY` — create user (**this instance requires a `password`** in the create-user body), then `POST /v1/sessions {user_id}`, then `POST /v1/sessions/{id}/tokens` for a short-lived JWT.
2. **Seed consents before hitting consent-gated routes.** `requireConsent` uses the strict `hasConsent` (needs a granted row); rows are only seeded on first `GET /api/consents`. A fresh user gets 403 `consent_required` on e.g. `/api/coach/message` until that GET runs — mirror the app's call order.
3. Build the request body with the app's own pure libs (`node --import tsx` on a temp script importing demoData/scoreEngine/coach) so the payload is byte-equivalent to what the client sends.
4. Delete the test Clerk user afterwards.

**Why:** the UI E2E route failed 5x in a row for infra reasons; API-boundary verification with a real Clerk session + real LLM stream covers the same server contract.

**How to apply:** any time a task demands E2E verification of an authed api-server route and browser testing is flaky/slow.

Related fact verified 2026-07-02: the Twin "Score jetzt verbessern" flow — LLM answer (via `improveNow` context) and deterministic fallback name the same lever by construction (`buildImproveNowContext` is the single source for both); client gate `aiProcessingConsentGranted` short-circuits before network, server independently enforces 403 on revoked `ai_processing`.
