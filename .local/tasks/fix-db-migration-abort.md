# Fix aborting DB migrations

## What & Why
Every authenticated API request currently fails with HTTP 500 because the database is missing the `users.is_demo_account` column (the server logs show `requireAuth` crashing with `column "is_demo_account" does not exist`). This breaks the Admin Dashboard, Partner Dashboards, recommendations, score history — anything behind auth.

Root cause is upstream of the missing column: the inline migration runner applies migrations sequentially in one loop, and the **first** migration (`0010_articles`) uses `CREATE TYPE IF NOT EXISTS "article_status" ...`. PostgreSQL does **not** support `IF NOT EXISTS` on `CREATE TYPE`, so that statement throws a syntax error every startup, the migration is rolled back and never recorded in `_migrations`, and the loop aborts before reaching `0011` (which adds `is_demo_account` and the other entitlement/trial columns) and the later migrations (`0012`–`0014`). So those columns/tables never get created.

## Done looks like
- Authenticated API endpoints (e.g. `/api/recommendations/today`, `/api/scores/history`, Admin/Partner dashboard calls) return 200 instead of 500.
- The `users` table has `is_demo_account` plus the other columns from migration `0011`, and the tables/columns from `0012`–`0014` exist.
- The migration runner completes cleanly on startup with no "Schema migration failed" error in the logs, and all migrations are recorded in `_migrations`.
- Re-running the migrations on an already-migrated database is still a harmless no-op (idempotent).

## Out of scope
- The "Could not connect to development server" Expo/Metro issue from the screenshot — that is an operational reconnect/restart, not a code bug, and is unrelated to this fix.
- Any new product features or schema changes beyond making the existing pending migrations actually apply.

## Steps
1. **Make the type creation valid Postgres** — Replace the unsupported `CREATE TYPE IF NOT EXISTS "article_status" ...` in the `0010_articles` migration with a guarded equivalent that is idempotent (e.g. a `DO` block that creates the enum only when it does not already exist), so the statement no longer throws when the type is absent *or* already present.
2. **Harden the runner so one bad migration can't silently block all later ones** — Ensure a failure in any single migration is surfaced clearly and does not prevent independent later migrations from being attempted/recorded (keep each migration's own transaction, but don't let an early failure abort the entire pending set without a loud, actionable error). Keep the existing `_migrations` tracking and idempotent SQL guarantees.
3. **Apply the now-fixed migrations to the current dev database** — After the fix, run the migrations against the dev DB so `is_demo_account` and the other missing columns/tables actually land (the columns are defined in the schema but never reached the DB). Confirm the `_migrations` table records `0010`–`0014`.
4. **Verify the fix end-to-end** — Restart the API server and confirm the previously-failing authenticated routes return 200, `requireAuth` no longer crashes, and the migration log shows a clean "Schema migration check complete" with no errors.

## Relevant files
- `lib/db/src/runMigrations.ts:32-145`
- `lib/db/src/runMigrations.ts:168-215`
- `lib/db/src/schema/users.ts`
- `lib/db/migrations/0011_users_entitlement_columns.sql`
- `artifacts/api-server/src/lib/auth.ts:65`
