import { z } from "zod/v4";
/**
 * Kap. 12 — structured outcome-feedback for one recommendation/action card.
 *
 * One row per recommendation (unique on recommendationId), filled in over
 * time as more information becomes available:
 *  1. `adherenceStatus` + `subjectiveEffect` are submitted right after the
 *     card is acted on (or dismissed).
 *  2. `outcomeDelta`/`biometricDelta`/`biometricMetricKey` are added a day
 *     later, once the follow-up day's data exists (recovery_protocol /
 *     plan_adjustment kinds only — see @workspace/score-engine outcomeDelta).
 *  3. `safetyStatus`/`safetyNote` can be submitted at any time as a
 *     dedicated abort/red-flag signal for later guardrail evaluation.
 *
 * This is purely observational — it never feeds back into the deterministic
 * score or recommendation ranking. The existing "action moves today's score"
 * feedback loop (feedbackLoop.ts) is unchanged.
 */
export declare const outcomeFeedbackTable: import("drizzle-orm/pg-core").PgTableWithColumns<{
    name: "outcome_feedback";
    schema: undefined;
    columns: {
        id: import("drizzle-orm/pg-core").PgColumn<{
            name: "id";
            tableName: "outcome_feedback";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
            driverParam: string;
            notNull: true;
            hasDefault: true;
            isPrimaryKey: true;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        userId: import("drizzle-orm/pg-core").PgColumn<{
            name: "user_id";
            tableName: "outcome_feedback";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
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
        recommendationId: import("drizzle-orm/pg-core").PgColumn<{
            name: "recommendation_id";
            tableName: "outcome_feedback";
            dataType: "string";
            columnType: "PgUUID";
            data: string;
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
        date: import("drizzle-orm/pg-core").PgColumn<{
            name: "date";
            tableName: "outcome_feedback";
            dataType: "string";
            columnType: "PgDateString";
            data: string;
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
        adherenceStatus: import("drizzle-orm/pg-core").PgColumn<{
            name: "adherence_status";
            tableName: "outcome_feedback";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        subjectiveEffect: import("drizzle-orm/pg-core").PgColumn<{
            name: "subjective_effect";
            tableName: "outcome_feedback";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        biometricMetricKey: import("drizzle-orm/pg-core").PgColumn<{
            name: "biometric_metric_key";
            tableName: "outcome_feedback";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        biometricDelta: import("drizzle-orm/pg-core").PgColumn<{
            name: "biometric_delta";
            tableName: "outcome_feedback";
            dataType: "number";
            columnType: "PgDoublePrecision";
            data: number;
            driverParam: string | number;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        outcomeDelta: import("drizzle-orm/pg-core").PgColumn<{
            name: "outcome_delta";
            tableName: "outcome_feedback";
            dataType: "number";
            columnType: "PgDoublePrecision";
            data: number;
            driverParam: string | number;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: undefined;
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        safetyStatus: import("drizzle-orm/pg-core").PgColumn<{
            name: "safety_status";
            tableName: "outcome_feedback";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        safetyNote: import("drizzle-orm/pg-core").PgColumn<{
            name: "safety_note";
            tableName: "outcome_feedback";
            dataType: "string";
            columnType: "PgText";
            data: string;
            driverParam: string;
            notNull: false;
            hasDefault: false;
            isPrimaryKey: false;
            isAutoincrement: false;
            hasRuntimeDefault: false;
            enumValues: [string, ...string[]];
            baseColumn: never;
            identity: undefined;
            generated: undefined;
        }, {}, {}>;
        createdAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "created_at";
            tableName: "outcome_feedback";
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
        updatedAt: import("drizzle-orm/pg-core").PgColumn<{
            name: "updated_at";
            tableName: "outcome_feedback";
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
export declare const insertOutcomeFeedbackSchema: z.ZodObject<{
    date: z.ZodString;
    userId: z.ZodUUID;
    recommendationId: z.ZodUUID;
    adherenceStatus: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    subjectiveEffect: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    biometricMetricKey: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    biometricDelta: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    outcomeDelta: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    safetyStatus: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    safetyNote: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, {
    out: {};
    in: {};
}>;
export type InsertOutcomeFeedback = z.infer<typeof insertOutcomeFeedbackSchema>;
export type OutcomeFeedback = typeof outcomeFeedbackTable.$inferSelect;
//# sourceMappingURL=outcomeFeedback.d.ts.map