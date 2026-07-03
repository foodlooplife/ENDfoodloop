---
name: Schema-migrations sync check
description: How the automated check for missing Drizzle migrations works and why a grandfather baseline exists.
---

`lib/db/src/schemaMigrationsSync.test.ts` (validation step `schema-migrations-sync`) statically diffs every Drizzle schema column (`schema/*.ts`) against the raw SQL text of `MIGRATIONS` in `runMigrations.ts` — no DB connection needed.

**Why a baseline file exists:** most base tables predate the idempotent-SQL migration convention (they were created by an earlier one-off schema push). Those columns have no real CREATE/ALTER entry and never will. A frozen baseline allowlist grandfathers exactly that pre-existing debt so the check is actionable rather than permanently red.

**How to apply:** the test only fails when a column is uncovered by migrations *and* absent from the baseline — i.e. a genuinely new/renamed column added without a migration. Never "fix" a failure by adding the new column straight into the baseline — that defeats the check's purpose; add a real migration instead. Shrinking the baseline when legacy debt gets a real migration is encouraged.
