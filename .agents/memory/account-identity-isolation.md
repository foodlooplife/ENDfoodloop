---
name: Account identity isolation (client + server)
description: Root causes and fix pattern for "landed in another account / no account" bugs — client-side AsyncStorage cross-contamination and server-side JIT-provisioning email takeover.
---

FoodLoop had two independent, compounding root causes for users landing in
the wrong account (or no account) after login/registration:

1. **Client-side (AsyncStorage cross-contamination).** All app state
   (FoodLoopContext, buddy, widgets, rehab, twin memory, billing/tier cache,
   connect store, etc.) was namespaced by key name only, never by user. On
   sign-out/sign-in on the same device, hydrate-on-mount effects loaded the
   *previous* user's blob before any new-user check could run, and a sync
   manager could even upload that stale blob to the new account's server row.
2. **Server-side (JIT-provisioning email takeover).** `requireAuth`'s
   `insert(...).onConflictDoUpdate({ target: email, set: { clerkUserId } })`
   silently reassigned an EXISTING, already-linked user row's `clerkUserId`
   to any new Clerk identity signing in with a matching email — a genuine
   account-takeover bug, not just a UX glitch.

**Fix pattern (generalizes beyond FoodLoop):**
- Client: gate all state-provider mounting behind an identity check that
  runs *before* any provider mounts (not inside a `useEffect` after mount).
  Track an "owner" sentinel key; on mismatch, wipe every other storage key
  via `getAllKeys()`/`multiRemove`, then remount providers so in-memory React
  state resets too — never trust a provider's own hydrate effect to self-heal.
- Server: JIT email-linking must only auto-link a row when it has never been
  claimed (`clerkUserId IS NULL`). If the email row is already linked to a
  *different* Clerk identity, reject (409), never silently relink — both
  `clerkUserId` and `email` being unique columns is not sufficient protection
  on its own, since `onConflictDoUpdate` bypasses that distinction.

**Why:** any storage/DB layer that keys by a mutable identity attribute
(device, email) instead of a hard identity check will eventually merge two
different accounts' data — this is a common failure family, not FoodLoop-
specific, and worth checking for on any multi-user app with local caching
or upsert-by-email provisioning.

**How to apply:** when debugging "wrong account" / "no account" reports,
check both ends: (a) does any client cache key survive a sign-out/sign-in
cycle without a hard identity match, and (b) does server JIT provisioning
ever mutate an existing row's identity column based on a soft match like
email, without confirming the row was previously unclaimed.
