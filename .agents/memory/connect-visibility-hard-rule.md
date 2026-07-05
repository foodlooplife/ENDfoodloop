---
name: Connect post-visibility hard rule
description: How FoodLoop Connect enforces public/followers post visibility server-side, and how it's tested.
---

The server never trusts a client-sent `visibility` value or `req.dbUser`'s
JIT-provisioning snapshot for gating "public"/"followers" posts. On every
write, the route re-reads `isVerified` + `publicPostingEnabled` fresh from
the `users` table and clamps through a pure function
(`resolveConnectPostVisibility`) before persisting.

**Why:** `req.dbUser` can be stale (set once at auth-provisioning time) and
a malicious client could otherwise forge these flags in the request body to
unlock public distribution without admin verification.

**How to apply:** any new write path that can set/change a Connect post's
visibility must re-select the author's gate flags from `usersTable` inline
(never reuse a cached/request-scoped copy). Test both the pure clamp
function exhaustively (all flag × visibility combinations) AND at least one
route-level integration test that forges `req.dbUser` with unauthorized
flags but seeds the DB row as unauthorized, asserting the DB wins.
