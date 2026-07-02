---
name: Clerk auth in FoodLoop monorepo
description: How real auth + roles replaced the hardcoded demo user across the Expo app and shared api-server.
---

# Clerk auth + roles (FoodLoop)

Replit-managed Clerk provides identity; the deterministic local demo data is kept.
Auth only supplies the signed-in account + backend `users` record.

## Server (api-server)
- `requireAuth` resolves the Clerk userId, JIT-upserts a `users` row by `clerkUserId`, attaches `req.dbUser`. `requireRole(...roles)` guards admin surfaces.
- `/api/healthz` is intentionally public; every data router and `/me` + `/admin` require auth.
- **Restart the api-server workflow after adding/mounting routes** — the dev workflow runs a built bundle (esbuild), so newly added routers 404 until rebuilt. A 404 (not 401) on a freshly added authed route almost always means a stale build, not a routing bug. Verify with `curl localhost:80/api/<route>` expecting 401 unauthenticated.

## Expo app
- `@clerk/expo` (NOT `@clerk/clerk-expo`). Custom sign-in/sign-up screens are required (runs in Expo Go); email/password via `useSignIn`/`useSignUp`, Google/Apple via `useSSO` + `AuthSession.makeRedirectUri()`.
- Gating uses expo-router `Stack.Protected guard={...}` in the root `_layout` (one block for `(auth)` when signed out, one for all app screens when signed in). The `(tabs)/_layout` onboarded gate stays untouched.
- `setAuthTokenGetter(() => getToken())` (mobile only) attaches the bearer token to generated API calls.
- Identity bridge: a headless `AccountSync` calls `useGetMe` (enabled on `isSignedIn`) and pushes `{id,email,name,role}` into FoodLoopContext, which derives `displayName` in-memory (never persisted) — this is what replaced hardcoded "Anna".

## Gotcha: generated query-hook options require `queryKey`
The Orval-generated `useGetMe` types `query` as full `UseQueryOptions` (not Partial), so passing just `{ enabled }` fails typecheck (TS2741 missing `queryKey`). Pass `queryKey: getGetMeQueryKey()` alongside `enabled`. Same pattern applies to any generated read hook here.

## Single-screen auth UI is canonical
`app/(auth)/index.tsx` is the one live auth screen — it internally switches between Welcome/SignIn/SignUp/Forgot/ResetCode panels (an `AuthPanel` union) and is the default `(auth)` route. It also owns the cinematic dark theme (LoginLoopBg animated background, staggered fades, biometric re-login, demo login) — this is the ONE sanctioned non-monochrome exception besides the Twin hologram. Do not create/redesign separate `sign-in.tsx`/`sign-up.tsx` route files for auth work; check they're actually reachable before "fixing" them, they're a common source of stale dead code once index.tsx absorbs a feature.

## Env wiring
- dev: prepend `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY=$CLERK_PUBLISHABLE_KEY` to the Expo `dev` script.
- build.js (prod Metro env): forward `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` + `EXPO_PUBLIC_CLERK_PROXY_URL` (`https://${domain}${CLERK_PROXY_URL}` when set). Copy ClerkProvider props (`publishableKey`, `tokenCache`, `proxyUrl`) verbatim — no NODE_ENV gates; env vars are empty in dev, auto-populated in prod.
