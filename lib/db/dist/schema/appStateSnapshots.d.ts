/**
 * Per-user app-state snapshot for cloud sync & backup.
 *
 * Stores the complete `Persisted` blob from the mobile app. One row per user —
 * upserted on every upload so the table never grows unbounded. The `updatedAt`
 * timestamp is set by the CLIENT (not the DB default) so two devices can race
 * and the server keeps the most recently modified snapshot ("last writer wins").
 *
 * The score is never stored here — it is always recomputed deterministically
 * from the metrics after a restore. Only the user-entered state (check-ins,
 * meals, workouts, protocols, etc.) is persisted.
 */
export declare const appStateSnapshotsTable: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "app_state_snapshots";
    schema: undefined;
    columns: {
        userId: import("drizzle-orm/pg-core").PgColumn<{
            name: "user_id";
            tableName: "app_state_snapshots";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        payload: import("drizzle-orm/pg-core").PgColumn<{
            name: "payload";
            tableName: "app_state_snapshots";
            dataType: "json";
            columnType: "PgJsonb";
            data: unknown;
            driverParam: unknown;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        clientUpdatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "client_updated_at";
            tableName: "app_state_snapshots";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        serverUpdatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "server_updated_at";
            tableName: "app_state_snapshots";
            dataType: "date";
            columnType: "PgTimestamp";
            data: Date;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
    };
    dialect: "pg";
}>;
export type AppStateSnapshot = typeof appStateSnapshotsTable.$inferSelect;
//# sourceMappingURL=appStateSnapshots.d.ts.map