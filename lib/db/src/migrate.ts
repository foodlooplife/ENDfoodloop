/**
 * Non-interactive CLI migration runner.
 *
 * Applies all pending schema migrations to the database pointed at by
 * DATABASE_URL using the same idempotent `runAppMigrations` the api-server runs
 * at startup. This is the single source of truth for the dev database schema
 * and is invoked by `scripts/post-merge.sh` after every task merge.
 *
 * Unlike `drizzle-kit push`, this:
 *   - never prompts (no TTY required), and
 *   - never drops columns/tables (migrations are additive, IF NOT EXISTS).
 *
 * Run with: pnpm --filter @workspace/db run migrate
 */
import { pool, runAppMigrations, type MigrationLogger } from "./index.js";

let hadError = false;

const logger: MigrationLogger = {
  info: (obj, msg) => console.log(msg, obj),
  debug: () => {},
  warn: (obj, msg) => console.warn(msg, obj),
  error: (obj, msg) => {
    hadError = true;
    console.error(msg, obj);
  },
};

async function main(): Promise<void> {
  await runAppMigrations(pool, logger);
  await pool.end();

  if (hadError) {
    console.error("Migration runner reported errors — failing post-merge.");
    process.exit(1);
  }

  console.log("Schema migrations applied successfully.");
}

main().catch((err) => {
  console.error("Fatal error running migrations:", err);
  process.exit(1);
});
