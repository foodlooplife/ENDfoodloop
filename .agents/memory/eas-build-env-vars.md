---
name: EAS build env vars vs Replit secrets
description: Replit-managed EXPO_PUBLIC_* secrets do not automatically reach EAS cloud builds; production/preview profiles need their own env block.
---

Replit's env var / secrets system injects `EXPO_PUBLIC_*` values into the local
dev workflow (`expo start`), but EAS cloud builds run on Expo's own
infrastructure and never see Replit's secret store. Any `process.env.EXPO_PUBLIC_*`
value the app reads at build time must also be declared explicitly in
`eas.json` under `build.<profile>.env` (mirroring the existing
`EXPO_PUBLIC_API_URL` pattern), or it silently becomes `undefined` in the
shipped binary.

**Why:** found during an App Store readiness audit — `constants/legal.ts`
read `EXPO_PUBLIC_PRIVACY_URL` / `EXPO_PUBLIC_TERMS_URL` from `process.env`
with no fallback (intentional, to avoid opening a placeholder domain), and
those vars were only ever set as Replit dev secrets pointing at the Replit
dev domain. A real EAS build would have shipped with dead/empty legal links.

**How to apply:** whenever you add a new `EXPO_PUBLIC_*` env-dependent
constant that must work in a production Expo build (URLs, feature flags,
etc.), add it to every relevant `eas.json` build profile pointing at the
real production value — don't assume "it's set as a Replit secret" is
sufficient.
