import * as schema from "./schema";
export declare const pool: import("pg").Pool;
export declare const db: import("drizzle-orm/node-postgres").NodePgDatabase<typeof schema> & {
    $client: import("pg").Pool;
};
export * from "./schema";
export { runAppMigrations, MIGRATIONS } from "./runMigrations.js";
export type { MigrationLogger } from "./runMigrations.js";
//# sourceMappingURL=index.d.ts.map