/**
 * Regression guard for the class of bug where a Drizzle schema column exists
 * in `lib/db/src/schema/*.ts` with no matching migration in
 * `lib/db/src/runMigrations.ts`. That drift is invisible at typecheck time
 * (Drizzle's TS types don't know about the real database) and only surfaces
 * in production as "column ... does not exist" once the code path runs —
 * this is exactly how `profileCompletedAt` / `profileReminderSentAt` on
 * `partner_applications` slipped through and crashed the reminder scheduler.
 *
 * This test never touches a real database. It statically compares:
 *   - every column Drizzle knows about for every exported table (schema/*.ts)
 *   - against the raw SQL text of every entry in MIGRATIONS
 *
 * For each table it collects all `CREATE TABLE ... "table"` and
 * `ALTER TABLE "table"` statements across all migrations (migrations are
 * additive/idempotent, so a column can legitimately be introduced in a
 * CREATE and later columns bolted on via later ALTERs) and checks every
 * column's snake_case SQL name appears as a quoted identifier somewhere in
 * that combined text.
 *
 * Grandfathering: most base tables (users, health_connections, scores, ...)
 * were originally created via a one-off `drizzle-kit push` *before* the
 * MIGRATIONS-tracking convention started (see `lib/db/migrations/0010_*`
 * onward), so those columns legitimately have no matching CREATE/ALTER
 * statement. `schemaMigrationsBaseline.json` is a frozen allowlist of
 * exactly that pre-existing debt. The test only fails when a column is
 * uncovered AND not already in the baseline — i.e. a *new* schema column
 * (or column on an already-tracked table) was added without a migration.
 * Fixing legacy debt by adding a real migration and removing an entry from
 * the baseline is always fine; adding a *new* column straight into the
 * baseline defeats the purpose of this test and must not be done.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { is } from "drizzle-orm";
import * as schema from "./schema/index.js";
import { MIGRATIONS } from "./runMigrations.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

function stripLeadingSqlComments(statement: string): string {
  const lines = statement.split("\n");
  let i = 0;
  while (
    i < lines.length &&
    (lines[i].trim() === "" || lines[i].trim().startsWith("--"))
  ) {
    i++;
  }
  return lines.slice(i).join("\n").trim();
}

function collectTableStatements(
  migrationSql: string,
  tableName: string,
): string[] {
  const statements = migrationSql
    .split(";")
    .map((s) => stripLeadingSqlComments(s))
    .filter(Boolean);

  const createRe = new RegExp(
    `^CREATE TABLE(\\s+IF NOT EXISTS)?\\s+"${tableName}"`,
    "i",
  );
  const alterRe = new RegExp(`^ALTER TABLE\\s+"${tableName}"`, "i");

  return statements.filter((s) => createRe.test(s) || alterRe.test(s));
}

test("every Drizzle schema column has a corresponding migration (or is a documented pre-existing exception)", () => {
  const tables = (Object.values(schema) as unknown[]).filter(
    (value): value is PgTable => is(value, PgTable),
  );

  assert.ok(
    tables.length > 0,
    "expected to find at least one Drizzle table exported from schema/index.ts",
  );

  const baseline: { grandfathered: string[] } = JSON.parse(
    readFileSync(join(__dirname, "schemaMigrationsBaseline.json"), "utf-8"),
  );
  const grandfathered = new Set(baseline.grandfathered);

  const allMigrationSql = MIGRATIONS.map((m) => m.sql).join("\n");
  const newlyUncovered: string[] = [];

  for (const table of tables) {
    const config = getTableConfig(table);
    const tableName = config.name;
    const combinedText = collectTableStatements(
      allMigrationSql,
      tableName,
    ).join("\n");

    for (const column of config.columns) {
      const key = `${tableName}.${column.name}`;
      const columnRe = new RegExp(`"${column.name}"`);

      if (!columnRe.test(combinedText) && !grandfathered.has(key)) {
        newlyUncovered.push(
          `${key} has no matching CREATE/ALTER statement in runMigrations.ts and is not in the schemaMigrationsBaseline.json grandfather list.`,
        );
      }
    }
  }

  assert.deepEqual(
    newlyUncovered,
    [],
    `Found schema columns with no matching migration — add an entry to MIGRATIONS in lib/db/src/runMigrations.ts:\n${newlyUncovered.join("\n")}`,
  );
});
