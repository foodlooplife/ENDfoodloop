-- Migration: Users table — entitlement, trial and demo columns
-- Applied: 2026-06-29 (executeSql — dev DB)
-- Production: applied automatically by Replit Publish flow (dev→prod schema diff)
-- Columns: is_demo_account, trial_tier, trial_ends_at,
--           store_entitlement, store_entitlement_expires_at
--
-- Background:
--   These columns were defined in lib/db/src/schema/users.ts but never
--   propagated to the database because the post-merge script called
--   `drizzle-kit push` (interactive, requires TTY) which silently no-oped in
--   the CI/post-merge context. requireAuth was crashing with:
--     "column is_demo_account does not exist"
--   causing every authenticated API request — including all Admin Dashboard
--   calls — to fail with 500.
--
-- Root-cause fix: scripts/post-merge.sh now calls push-force (non-interactive)
--   so schema changes land in dev automatically on every task merge.

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "is_demo_account"              BOOLEAN     NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "trial_tier"                   TEXT,
  ADD COLUMN IF NOT EXISTS "trial_ends_at"                TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "store_entitlement"            TEXT,
  ADD COLUMN IF NOT EXISTS "store_entitlement_expires_at" TIMESTAMPTZ;
