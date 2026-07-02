---
name: Native iOS bundle verification
description: How to verify the native (iOS) Metro bundle in this environment — expo export dies; use the running Metro dev server instead.
---

`npx expo export --platform ios` does NOT survive in this container — the process silently dies mid-bundle (even detached via setsid with 8 GB heap). Do not keep retrying it.

**How to verify the native bundle instead:**
1. Ensure the expo workflow is running (`artifacts/health-coach: expo`).
2. Get the exact iOS bundle URL from the manifest:
   `curl -H "expo-platform: ios" -H "Accept: application/expo+json,application/json" https://$REPLIT_EXPO_DEV_DOMAIN/` → `launchAsset.url`
   (The monorepo entry path is the pnpm store path `node_modules/.pnpm/expo-router@…/node_modules/expo-router/entry.bundle` — the plain `/node_modules/expo-router/entry.bundle` path 404s because Metro's project root is the workspace root.)
3. Curl that URL with `lazy=false` and `transform.bytecode=0` (~2 min, ~28 MB in dev). HTTP 200 + workflow log line `iOS Bundled … (N modules)` = native bundle compiles; grep the JS for your modules to confirm inclusion.

**Why:** iOS/native Metro compiles ~400 more modules than web (native-only branches, view-shot, GL); web bundle + tsc alone miss native-only failures.

**How to apply:** whenever a task requires "verify on native/iOS" and no physical device is available, this is the strongest available check (plus typecheck). A real-device smoke test still needs the user via Expo Go QR or EAS build.
