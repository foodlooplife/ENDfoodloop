---
name: Post-merge schema sync via runAppMigrations (not drizzle-kit push)
description: How the dev DB schema is kept in sync after task merges, and the rule every schema change must follow.
---

The post-merge setup applies the dev DB schema by running the idempotent
migration runner (`runAppMigrations`, exposed as the `@workspace/db` `migrate`
script) — NOT `drizzle-kit push`.

**Why push was wrong:** `drizzle-kit push --force` is schema-diff tooling, not a
no-stdin setup primitive. It still hits an interactive TTY rename/schema-conflict
prompt (`--force` does NOT bypass that prompt — only data-loss confirmation), so
it hung and timed out in the stdin-closed post-merge context. `--force` is also
destructive: it can auto-accept dropping columns/tables. The inline migration
runner is non-interactive, additive-only (IF NOT EXISTS), transaction-wrapped per
migration, and is the SAME path the api-server runs at startup — so post-merge
and runtime now agree.

**Single source of truth:** the inline `MIGRATIONS` array in
`lib/db/src/runMigrations.ts` (tracked in a `_migrations` table) owns the schema.
The drizzle TS schema (`lib/db/src/schema`) and these inline migrations are a
DUAL source of truth.

**RULE — every change to `lib/db/src/schema` must append a matching idempotent
inline migration** to `runMigrations.ts`. If you skip it, post-merge passes
GREEN but the DB stays stale and authenticated API requests 500 (e.g. the
`column "is_demo_account" does not exist` outage came from exactly this).
Do NOT "fix" drift by reintroducing `drizzle-kit push` into post-merge.

**Stale lib declarations after merge:** post-merge also runs
`pnpm run typecheck:libs` (tsc --build) right after install. The `lib/*/dist`
.d.ts outputs are gitignored, so a merge can leave them stale relative to the
merged sources — leaf typechecks (e.g. `pnpm --filter @workspace/health-coach
run typecheck`) resolve `@workspace/*` via these dist files and go red with
"property does not exist" errors even though the committed generated source is
correct. If a leaf typecheck fails on a field that IS in the generated source,
rebuild libs before touching the spec. Timeout is 120s to allow a cold rebuild.

**Postgres gotcha:** there is NO `CREATE TYPE IF NOT EXISTS`. Use a guard:
`DO $$ BEGIN CREATE TYPE "x" AS ENUM (...); EXCEPTION WHEN duplicate_object THEN NULL; END $$;`
The runner stops the WHOLE chain on the first throwing statement (the loop
rethrows), so one invalid statement in an early migration silently blocks every
later migration — verify with `SELECT id FROM _migrations`, not just "it ran".
