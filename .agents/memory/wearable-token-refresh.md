---
name: Wearable token refresh contract
description: How Oura/WHOOP OAuth tokens stay fresh and how an expired connection propagates server→app.
---

# Wearable token refresh & expiry contract

Cross-layer contract for keeping wearable connections alive (FoodLoop, Oura/WHOOP).

**Server (`artifacts/api-server/src/lib/health/wearable/`)**
- `errors.ts`: `WearableAuthError` = provider returned HTTP 401 (token rejected). `ConnectionExpiredError` = refresh itself failed (revoked/invalid refresh token).
- Each live provider (`oura.ts`, `whoop.ts`) exports `refreshToken(conn)` and throws `WearableAuthError` from its fetch path on a 401.
- `wearableOAuth.ts` `fetchLiveProviderSamples`: proactive refresh when stored token is already past `expiresAt`; reactive refresh-and-single-retry on `WearableAuthError`.
- `refreshAndPersist`: on success persists fresh tokens + `status="connected"`. On any non-`ConnectionExpiredError` failure it flips the row to `status="expired"`, writes audit `"health_source_expired"`, and throws `ConnectionExpiredError`.
- `/wearable-sync` catches `ConnectionExpiredError` → `409 {error:"connection_expired", message:"Verbindung abgelaufen — erneut verbinden", provider}`.

**Why:** tokens expire silently; without auto-refresh a connection just stops importing with no signal. The 409 is the single agreed expiry signal between server and app.

**How to apply:** any new live wearable provider must mirror this (export `refreshToken(conn)`, throw `WearableAuthError` on 401, be wired into `fetchLiveProviderSamples`). The app (`useWearableConnect.sync`) maps HTTP 409 → outcome reason `"expired"`; `connected-apps.tsx` renders the reconnect prompt off `conn.status === "expired"`. Don't invent a different status string or a 401/500 for expiry — the app keys on 409 + `status==="expired"`.
