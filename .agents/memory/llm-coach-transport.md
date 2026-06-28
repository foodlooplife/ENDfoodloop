---
name: LLM Coach transport (RN SSE)
description: How the FoodLoop AI Coach streams LLM answers from the api-server to the Expo app, and the guardrail/fallback contract.
---

# LLM Coach transport

The Coach has TWO brains that must stay in sync:
- **Server LLM** (api-server `/api/coach/*`, OpenAI proxy) — produces the *explanatory text*.
- **Deterministic generator** (`lib/coach.ts` `generateCoachResponse`) — ALWAYS the source of the action-chips, and the full fallback.

**Streaming on React Native must use XMLHttpRequest, not fetch.** RN's `fetch` has no `response.body`/ReadableStream, so SSE is read by re-parsing the growing `xhr.responseText` on each `readyState===3` tick (split on `\n\n`, lines starting `data:`). This works on native AND web. Do not reach for fetch streaming or add a streams polyfill.

**Guardrail contract (both server + client):**
- `classifyCoachSafety` runs BEFORE the model (flagged question never reaches the LLM) and AFTER on the full output (post-flag → `safetyOverride` SSE frame replaces the bubble).
- The LLM only EXPLAINS the deterministic score; it never recomputes it. System prompt enforces this.

**Consent + fallback:** LLM path requires sign-in AND the `ai_processing` consent (app demo block id "J", server consent machine-name `ai_processing`). On no-consent / signed-out / 401 / 403 / network / model error → fall back to the deterministic Coach. The streaming bubble renders growing text directly (no typewriter); only the deterministic fallback uses the typewriter (`liveIds`).

**Why:** keeps the app fully functional offline and without an API key, while the LLM is a consent-gated enhancement that can never bypass safety or alter the score.
