import pg from "pg";
/**
 * Minimal logger interface so the caller can inject pino (or any compatible
 * logger) without `lib/db` taking a hard dependency on pino.
 */
export interface MigrationLogger {
    info(obj: Record<string, unknown>, msg: string): void;
    debug(obj: Record<string, unknown>, msg: string): void;
    warn(obj: Record<string, unknown>, msg: string): void;
    error(obj: Record<string, unknown>, msg: string): void;
}
/**
 * Idempotent SQL migrations — embedded inline so this module has no dependency
 * on the file system layout at runtime (safe for any deployment context).
 *
 * Every statement uses IF NOT EXISTS / ADD COLUMN IF NOT EXISTS so re-running
 * on an already-migrated database is a harmless no-op. New migrations must be
 * appended to the end of this array and given a unique `id`.
 *
 * Execution is tracked in a `_migrations` table so each migration runs exactly
 * once, but the underlying SQL is idempotent as a second safety net.
 */
export declare const MIGRATIONS: Array<{
    id: string;
    sql: string;
}>;
/**
 * Runs all pending schema migrations against the given pg.Pool.
 *
 * Safe to call on every server startup — already-applied migrations are
 * skipped via the `_migrations` tracking table, and every migration's SQL
 * is idempotent regardless (IF NOT EXISTS / ADD COLUMN IF NOT EXISTS).
 *
 * Non-fatal: a failure logs an error and resolves rather than crashing the
 * server, because the production database may already have the schema in
 * place from a prior deployment.
 *
 * @param dbPool  The pg.Pool to run migrations against.
 * @param log     Optional pino-compatible logger; defaults to console.error on errors.
 */
export declare function runAppMigrations(dbPool: pg.Pool, log?: MigrationLogger): Promise<void>;
//# sourceMappingURL=runMigrations.d.ts.map