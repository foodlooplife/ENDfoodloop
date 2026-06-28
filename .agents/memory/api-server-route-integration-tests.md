---
name: api-server route integration tests
description: How to integration-test api-server Express routes that hit the drizzle DB without a live Postgres.
---

# api-server route integration tests

Route tests live in `artifacts/api-server/src/routes/__tests__/*.test.ts` and run under **vitest** (`vitest.config.ts` globs `src/**/*.test.ts`), even though the `package.json` `test` script only runs the lib `node --test` glob. Run them with `pnpm --filter @workspace/api-server exec vitest run <file>`.

**Pattern:** mount the real router with `supertest`, set `req.dbUser` in a tiny middleware (the real app mounts `requireAuth` upstream, so routers themselves don't), and `vi.mock("@workspace/db")`. Most existing tests stub `db.select/insert/...` with canned return values.

**To exercise a full multi-query pipeline** (e.g. import → aggregate → recompute → explanation), a canned stub isn't enough — you need a store that actually persists between queries. Technique used in `health-import-pipeline.test.ts`:
- `vi.mock("@workspace/db")` returns an in-memory `db` whose `select/insert/update/delete` builders are **thenables** (a `then` that resolves the computed rows), backed by `Map<tableName, rows[]>`.
- `vi.mock("drizzle-orm")` replaces `eq/and/gte/lt/lte/asc/desc/...` with plain descriptor objects `{op,col,val}`; the fake builders interpret them. Fake tables are Proxies returning `{_table,_name}` column descriptors.
- This keeps the **real** route logic, normalize/aggregate, score lib and `@workspace/score-engine` running — only storage is faked.

**Why:** lets one test prove imported wearable metrics genuinely move the recomputed score, catching regressions across all five layers without a DB.

**Gotcha:** `GetHealthSummaryByDateResponse` / score response Zod schemas require `id` and `userId` to be **UUIDs** — generate `crypto.randomUUID()` ids and use UUID user ids or `.parse()` throws.

**Gotcha (`drizzle-orm` mock must export `sql`):** any route that does `onConflictDoUpdate({ set: { col: sql\`excluded.col\` } })` (e.g. the health `/import` upsert) will 500 with "No 'sql' export is defined on the drizzle-orm mock" if the `vi.mock("drizzle-orm")` lacks `sql`. The fix the harness uses: mock `sql` as a tagged template returning a `{ __sql }` marker, AND in the fake-db `onConflictDoUpdate` resolve each `excluded.<col>` marker to the **incoming row's** value for that same key (the set key is the camelCase prop, so `row[key]` is correct) instead of blindly `Object.assign`-ing the marker object.

**Pre-existing (not your regression):** `pnpm --filter @workspace/api-server run typecheck` already fails in `billing.test.ts` (incomplete User fixtures) and `billing-sync.test.ts` (TS7022 self-referential mock vars); `scrub.test.ts` fails under vitest because it uses `node:test`. Don't chase these.
