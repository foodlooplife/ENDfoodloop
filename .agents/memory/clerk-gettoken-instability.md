---
name: Clerk getToken referential instability
description: "@clerk/expo's useAuth().getToken is a new function every render; using it as a raw useEffect/useCallback dependency causes infinite fetch loops."
---

`@clerk/expo`'s `useAuth()` hook (via `@clerk/react`) constructs a brand-new `getToken` closure on every call — it is never memoized upstream. Any `useEffect`/`useCallback` that lists the destructured `getToken` directly in its dependency array re-runs on every render. If that effect also calls `setState` (nearly all of them do, to store the fetch result), it creates a real infinite loop: render → effect fires → fetch → setState → render → new `getToken` → effect fires again → ...

**Why:** This caused hundreds of requests/minute against `/api/shop/products` and other endpoints, hammering the API server and ultimately surfacing as the app's global ErrorFallback ("Something went wrong") screen. It looked like a server/infra issue (port conflicts) at first, but the port conflicts were a separate, unrelated incident — the real bug persisted after infra was fixed and only became obvious by inspecting API server request-rate patterns (evenly-spaced bursts, not a single spike).

**How to apply:** Never destructure `getToken` straight from `useAuth()` when it will be used inside an effect/callback dependency array. Use `hooks/useStableGetToken.ts` instead — it wraps `useAuth()` in a ref and returns a referentially stable function via `useCallback(..., [])`. When adding any new Clerk-authenticated fetch hook, import `useStableGetToken` from the start rather than `useAuth().getToken`. Symptom to watch for when debugging a mysterious client crash or overload: check API server logs for a suspiciously high, evenly-paced request rate to one endpoint — that pattern indicates a render-loop, not a single failed request.
