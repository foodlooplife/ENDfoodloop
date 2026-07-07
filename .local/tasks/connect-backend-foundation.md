# FoodLoop Connect — Backend Foundation

## What & Why
Build the production backend for **FoodLoop Connect**, the private, Instagram-like community/accountability layer of FoodLoop. This task delivers the full data model, API contract, and hard-enforced business rules that the mobile app and admin dashboard consume. The single most important requirement from the spec: **visibility and verification rules must be enforced server-side, not just hidden in the UI.** A `public` (or `followers`) post may only be created when the author has `isVerified === true` AND `publicPostingEnabled === true`; normal users can only share `friends` / `selected_friends` / `private`. The backend is also the source of truth for username-based friendships, verification applications, moderation/reports, notifications, and the health-first feed ranking.

Connect is a layer over the existing Core Engine (Biological Score + 4 pillars), so the feed ranking must consume the user's current pillar context as a real ranking factor — Connect is part of FoodLoop, not a generic social feed.

This is contract-first: define everything in the OpenAPI spec, run codegen, then implement routes validated by the generated Zod schemas. Every new DB column needs a matching inline migration or the `schema-migrations-sync` validation step fails.

## Done looks like
- Normal users can be searched by unique `@username`, send/accept/reject friend requests, remove friends, and block users — all via authenticated API endpoints.
- Creating a post with `visibility: public` or `followers` is rejected by the server (403) unless the author is verified with public posting enabled — verified by an API-level test, not just UI.
- A friends-only / selected-friends / private post is only ever returned to users who are allowed to see it (author, accepted friends, or explicitly selected users); blocked users never see each other's content.
- Verified accounts can create public posts that surface in the public Creator feed; normal users' content never appears there.
- Users can submit a verification (creator) application with account type, links, reason, topics, and consent; status transitions (`draft`/`submitted`/`under_review`/`approved`/`rejected`/`needs_more_info`) are persisted and queryable.
- Admins (Clerk `role === "admin"`) can list/review applications, set status, grant/revoke verification, toggle `publicPostingEnabled`, and act on reports (remove content, suspend account).
- The Connect feed endpoints (`friends`, `for-you`, `creators`, `challenges`) return correctly-scoped, ranked results using a documented health-first ranking that includes a real Core-Engine-relevance factor.
- Reactions (FoodLoop-specific types), comments, saved posts, challenges + membership, reports, and Connect notifications all have working, tested endpoints.
- The generated `@workspace/api-zod` and `@workspace/api-client-react` reflect all new operations so downstream tasks can consume typed hooks.
- All new tables have matching inline migrations; `schema-migrations-sync` and workspace typecheck pass.

## Out of scope
- All mobile app UI (separate task) and the admin dashboard UI (separate task) — this task delivers only schema, contract, and server logic + tests.
- Reels, Direct Messages, and advanced creator analytics beyond the private counts the owner may read (structural/deferred per spec).
- Real media upload/transcoding pipeline — posts store media URLs; reuse existing object-storage patterns only if trivially available, otherwise accept URLs.
- The advanced ML-style algorithm; implement the deterministic first-version ranking described in the spec (sections 17 & 28).

## Steps
1. **Data model** — Add/extend Drizzle schemas for connect profiles (bio, pillar interests, privacy levels, allow-requests flags), friendships (requester/receiver/status), follows, posts (type, caption, media URLs, pillar tag, visibility, optional challenge/score link, health-disclaimer flag), selected-visibility users, reactions, comments, stories, saved posts, challenges + challenge members, verification applications, reports, and Connect notifications. Extend the user record with username, account type, `isVerified`, verification status, and `publicPostingEnabled`. Reuse the existing community/contentReports/partnerApplications tables where they already fit rather than duplicating. Add a matching inline migration for every new column.
2. **OpenAPI contract** — Define all Connect operations and schemas in the spec, then run codegen. Name request-body schemas with an `Input` suffix (not `Body`) to avoid the orval naming collision, and add every response field to the spec (unspecified fields are silently stripped).
3. **Friend & profile service** — Implement username search, friend request lifecycle (send/accept/reject/remove), block/unblock, own-friends and requests listing, and profile read endpoints (own profile exposes private counts; other profiles never expose friend/follower counts).
4. **Post & visibility service** — Implement create/update/delete post and the four scoped feed reads. Enforce the hard visibility rule centrally so it applies to both writes and reads. Include reactions, comments, and saved posts.
5. **Feed ranking** — Implement the deterministic health-first ranking (relationship, relevance, quality, freshness, diversity, safety penalty) with Core-Engine relevance (weakest pillar, biological score state, main limiter/opportunity, recovery/stress) as a genuine factor, using the existing server score pipeline for pillar context.
6. **Verification & admin service** — Implement application submit/status endpoints for users, and admin-only endpoints to review applications, change status, grant/revoke verification, toggle public posting, and add review notes. Gate admin endpoints on the existing role check.
7. **Moderation & notifications** — Implement report creation and admin review (remove content, suspend account, restrict public posting, remove verification), and the notification create/list/mark-read endpoints for the spec's event types.
8. **Tests** — Add API-level tests proving the hard rules: normal user cannot create public/followers posts; scoped feeds never leak non-permitted content; blocked users are excluded; verification/public-posting toggles change author capabilities; admin endpoints reject non-admins.

## Architectural constraints
- Server-enforced visibility/verification is mandatory; hiding a button is never sufficient.
- Every schema column needs an inline migration (`schema-migrations-sync`); never add new columns to the migrations baseline.
- Contract-first only: no hand-written client types; regenerate and commit codegen output.
- Never use `console.log` in server code — use `req.log` / the singleton logger.
- Do not fork the score engine; reuse the shared server score pipeline for pillar context.

## Relevant files
- `lib/api-spec/openapi.yaml`
- `lib/api-spec/orval.config.ts`
- `lib/db/src/schema/index.ts`
- `lib/db/src/schema/community.ts`
- `lib/db/src/schema/contentReports.ts`
- `lib/db/src/schema/partnerApplications.ts`
- `lib/db/src/schema/users.ts`
- `lib/db/src/schema/auditLog.ts`
- `lib/db/src/runMigrations.ts`
- `lib/db/src/schemaMigrationsBaseline.json`
- `lib/db/src/schemaMigrationsSync.test.ts`
- `artifacts/api-server/src/routes/index.ts`
- `artifacts/api-server/src/routes/community.ts`
- `artifacts/api-server/src/routes/connect.ts`
- `artifacts/api-server/src/routes/admin.ts`
- `artifacts/api-server/src/lib/auth.ts`
- `artifacts/api-server/src/lib/health/score.ts`
