---
name: Connect post-visibility hard rule
description: How FoodLoop Connect enforces public/followers post visibility server-side, and how it's tested.
---

The server never trusts a client-sent `visibility` value or `req.dbUser`'s
JIT-provisioning snapshot for gating "public"/"followers" posts. On every
write, the route re-reads `isVerified` + `publicPostingEnabled` fresh from
the `users` table and runs `evaluateConnectPostVisibilityRequest`
(`connectVisibility.ts`) before persisting. An *explicit* unauthorized
`public`/`followers` request is REJECTED with 403 `public_posting_not_allowed`
— it is never silently downgraded to "friends". Only an omitted/unrecognized
visibility value falls back to the "friends" default.

**Why:** `req.dbUser` can be stale (set once at auth-provisioning time) and
a malicious client could otherwise forge these flags in the request body to
unlock public distribution without admin verification. Silently downgrading
an explicit unauthorized request would also hide the permission failure from
the caller instead of surfacing it.

**How to apply:** any new write path that can set/change a Connect post's
visibility must re-select the author's gate flags from `usersTable` inline
(never reuse a cached/request-scoped copy) and call
`evaluateConnectPostVisibilityRequest`, returning 403 on `{ ok: false }`.
Test the pure function exhaustively (all flag × visibility combinations,
including the reject path) AND at least one route-level integration test
that forges `req.dbUser` with unauthorized flags but seeds the DB row as
unauthorized, asserting the DB wins and the request is rejected.
