/**
 * Kap. 12 — regression tests for the outcome-feedback lib:
 *  - submitOutcomeFeedback upserts adherence/subjective/safety fields only.
 *  - computeAndStoreOutcomeDelta computes outcome_delta only for
 *    recovery_protocol / plan_adjustment recommendations, only once day t+1
 *    exists, reusing the same baseline-mean convention as the score engine.
 *
 * Follows the in-memory fake-db pattern used by sync-state.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const { db, tables, resetStores, seed } = vi.hoisted(() => {
  type Row = Record<string, unknown>;
  type Col = { _table: string; _name: string };
  type EqCond = { op: "eq"; col: Col; val: unknown };
  type CompoundCond = { op: "and" | "or"; conds: Cond[] };
  type Cond = EqCond | CompoundCond;

  const stores = new Map<string, Row[]>();
  const store = (name: string): Row[] => {
    if (!stores.has(name)) stores.set(name, []);
    return stores.get(name)!;
  };

  const makeTable = (name: string) =>
    new Proxy(
      { __table: name },
      {
        get(_t, prop) {
          if (prop === "__table") return name;
          return { _table: name, _name: String(prop) } satisfies Col;
        },
      },
    ) as unknown as { __table: string } & Record<string, Col>;

  const tables = {
    recommendationsTable: makeTable("recommendations"),
    outcomeFeedbackTable: makeTable("outcome_feedback"),
    dailyHealthSummaryTable: makeTable("daily_health_summary"),
  };

  const evalCond = (cond: Cond | null | undefined, row: Row): boolean => {
    if (!cond) return true;
    switch (cond.op) {
      case "and": return (cond as CompoundCond).conds.every((c) => evalCond(c, row));
      case "or": return (cond as CompoundCond).conds.some((c) => evalCond(c, row));
      case "eq": return row[(cond as EqCond).col._name] === (cond as EqCond).val;
      default: return true;
    }
  };

  const makeSelect = () => {
    const state: { tableName: string; where: Cond | null; lim: number | null; order: string | null } = {
      tableName: "", where: null, lim: null, order: null,
    };
    const builder = {
      from(t: { __table: string }) { state.tableName = t.__table; return builder; },
      where(c: Cond) { state.where = c; return builder; },
      limit(n: number) { state.lim = n; return builder; },
      orderBy(_c: unknown) { state.order = "date"; return builder; },
      then(resolve: (v: Row[]) => void, reject: (e: unknown) => void) {
        try {
          let rows = store(state.tableName).filter((r) => evalCond(state.where, r));
          if (state.order === "date") rows = [...rows].sort((a, b) => (String(a.date) < String(b.date) ? -1 : 1));
          if (state.lim != null) rows = rows.slice(0, state.lim);
          resolve(rows.map((r) => ({ ...r })));
        } catch (e) { reject(e); }
      },
    };
    return builder;
  };

  const makeInsert = (t: { __table: string }) => {
    const state: { vals: Row | null; conflictKey: string | null; mode: "update" | "nothing" | null; setPatch: Row | null } = {
      vals: null, conflictKey: null, mode: null, setPatch: null,
    };
    const finish = () => {
      const s = store(t.__table);
      const ck = state.conflictKey;
      const incoming: Row = { id: `${t.__table}-${s.length + 1}`, ...state.vals! };
      const existing = ck ? s.find((r) => r[ck] === incoming[ck]) : undefined;
      let result: Row;
      if (existing) {
        if (state.mode === "nothing") {
          result = { ...existing };
        } else {
          Object.assign(existing, state.setPatch ?? incoming);
          result = { ...existing };
        }
      } else {
        result = { ...incoming };
        s.push(result);
      }
      return Promise.resolve([{ ...result }]);
    };
    const conflictBuilder = {
      returning: finish,
    };
    return {
      values(v: Row) { state.vals = v; return {
        onConflictDoUpdate(opts: { target: Col; set: Row }) {
          state.conflictKey = opts.target._name;
          state.mode = "update";
          state.setPatch = opts.set;
          return conflictBuilder;
        },
        onConflictDoNothing(opts: { target: Col }) {
          state.conflictKey = opts.target._name;
          state.mode = "nothing";
          return conflictBuilder;
        },
        returning: finish,
      }; },
    };
  };

  const db = {
    select: () => makeSelect(),
    insert: (t: { __table: string }) => makeInsert(t),
  };

  const resetStores = () => stores.clear();
  const seed = (tableName: string, rows: Row[]) => {
    store(tableName).push(...rows);
  };

  return { db, tables, resetStores, seed };
});

vi.mock("@workspace/db", () => ({
  db,
  recommendationsTable: tables.recommendationsTable,
  outcomeFeedbackTable: tables.outcomeFeedbackTable,
  dailyHealthSummaryTable: tables.dailyHealthSummaryTable,
}));

vi.mock("drizzle-orm", async (importOriginal) => {
  const actual = await importOriginal<typeof import("drizzle-orm")>();
  return {
    ...actual,
    eq: (col: unknown, val: unknown) => ({ op: "eq", col, val }),
    and: (...conds: unknown[]) => ({ op: "and", conds }),
  };
});

// summaryToDayMetrics needs @workspace/score-engine's real (unmocked) behavior,
// but score.ts also imports @workspace/db (mocked above) — that's fine since
// summaryToDayMetrics itself is a pure function that doesn't touch `db`.

import {
  getOrCreateOutcomeFeedback,
  submitOutcomeFeedback,
  computeAndStoreOutcomeDelta,
  sweepPendingOutcomeDeltas,
} from "./outcomeFeedback";

const USER = "user-1";

function summaryRow(date: string, overrides: Record<string, unknown> = {}) {
  return {
    id: `sum-${date}`,
    userId: USER,
    date,
    steps: null,
    activeEnergy: null,
    workoutsCount: null,
    exerciseMinutes: null,
    sleepDuration: null,
    deepSleep: null,
    remSleep: null,
    restingHr: null,
    avgHrv: 55,
    respiratoryRate: null,
    spo2: null,
    vo2max: null,
    weight: null,
    bodyFat: null,
    trainingLoad: null,
    recoveryIndex: null,
    stressIndex: null,
    dataQualityScore: 0,
    bloodGlucose: null,
    labVitaminD: null,
    labLdl: null,
    labHba1c: null,
    labCrp: null,
    labFerritin: null,
    labVitaminB12: null,
    labTsh: null,
    ekgRestingHr: null,
    ...overrides,
  };
}

function recommendationRow(id: string, date: string, kind: string, metricKey: string | null) {
  return {
    id,
    userId: USER,
    date,
    category: "recover",
    priority: 1,
    recommendationText: "Test",
    reason: "Test reason",
    inputMetricsJson: { kind, metricKey },
    completed: false,
  };
}

beforeEach(() => {
  resetStores();
});

describe("submitOutcomeFeedback", () => {
  it("returns null for a recommendation that doesn't belong to the user", async () => {
    seed("recommendations", [recommendationRow("rec-1", "2026-06-01", "recovery_protocol", "hrv")]);
    const result = await submitOutcomeFeedback("someone-else", "rec-1", { adherenceStatus: "done" });
    expect(result).toBeNull();
  });

  it("upserts adherence/subjective/safety fields, leaving outcome_delta untouched", async () => {
    seed("recommendations", [recommendationRow("rec-1", "2026-06-01", "recovery_protocol", "hrv")]);

    const first = await submitOutcomeFeedback(USER, "rec-1", { adherenceStatus: "done" });
    expect(first?.adherenceStatus).toBe("done");
    expect(first?.outcomeDelta ?? null).toBeNull();

    const second = await submitOutcomeFeedback(USER, "rec-1", {
      subjectiveEffect: "better",
      safetyStatus: "aborted",
      safetyNote: "Zu intensiv",
    });
    // Second submission is an upsert onto the SAME row (one row per recommendation).
    expect(second?.id).toBe(first?.id);
    expect(second?.adherenceStatus).toBe("done"); // preserved from the first submission
    expect(second?.subjectiveEffect).toBe("better");
    expect(second?.safetyStatus).toBe("aborted");
    expect(second?.safetyNote).toBe("Zu intensiv");
  });
});

describe("computeAndStoreOutcomeDelta", () => {
  it("is a no-op for kinds outside the Kap. 12 step-3 scope (e.g. fuel_protocol)", async () => {
    seed("recommendations", [recommendationRow("rec-fuel", "2026-06-05", "fuel_protocol", "protein")]);
    seed("daily_health_summary", [
      summaryRow("2026-06-04", { avgHrv: 50 }),
      summaryRow("2026-06-05", { avgHrv: 50 }),
      summaryRow("2026-06-06", { avgHrv: 70 }),
    ]);
    const result = await computeAndStoreOutcomeDelta(USER, "rec-fuel");
    expect(result).toBeNull();
  });

  it("is a no-op when day t+1 has not landed yet", async () => {
    seed("recommendations", [recommendationRow("rec-1", "2026-06-05", "recovery_protocol", "hrv")]);
    seed("daily_health_summary", [
      summaryRow("2026-06-04", { avgHrv: 50 }),
      summaryRow("2026-06-05", { avgHrv: 50 }),
    ]);
    const result = await computeAndStoreOutcomeDelta(USER, "rec-1");
    expect(result).toBeNull();
  });

  it("computes and persists outcome_delta once day t+1 exists (recovery_protocol / hrv)", async () => {
    seed("recommendations", [recommendationRow("rec-1", "2026-06-05", "recovery_protocol", "hrv")]);
    seed("daily_health_summary", [
      summaryRow("2026-06-03", { avgHrv: 50 }),
      summaryRow("2026-06-04", { avgHrv: 50 }),
      summaryRow("2026-06-05", { avgHrv: 50 }), // day t (the action day)
      summaryRow("2026-06-06", { avgHrv: 65 }), // day t+1 — better than the 50 baseline
    ]);

    const result = await computeAndStoreOutcomeDelta(USER, "rec-1");
    expect(result).not.toBeNull();
    expect(result?.biometricMetricKey).toBe("hrv");
    expect(result?.outcomeDelta).toBeGreaterThan(0); // HRV improved vs the no-action baseline

    // Idempotent: calling again upserts onto the same row rather than duplicating.
    const again = await computeAndStoreOutcomeDelta(USER, "rec-1");
    expect(again?.id).toBe(result?.id);
  });

  it("computes a negative outcome_delta for plan_adjustment/load_balance when training load spikes", async () => {
    seed("recommendations", [recommendationRow("rec-2", "2026-06-05", "plan_adjustment", "load_balance")]);
    seed("daily_health_summary", [
      summaryRow("2026-06-03", { trainingLoad: 60 }),
      summaryRow("2026-06-04", { trainingLoad: 60 }),
      summaryRow("2026-06-05", { trainingLoad: 60 }),
      summaryRow("2026-06-06", { trainingLoad: 100 }), // worse — much higher load than expected
    ]);

    const result = await computeAndStoreOutcomeDelta(USER, "rec-2");
    expect(result).not.toBeNull();
    expect(result?.outcomeDelta).toBeLessThan(0);
  });
});

describe("sweepPendingOutcomeDeltas", () => {
  it("backfills outcome_delta for every tracked rec whose day t+1 has landed", async () => {
    seed("recommendations", [
      recommendationRow("rec-hrv", "2026-06-05", "recovery_protocol", "hrv"),
      recommendationRow("rec-load", "2026-06-05", "plan_adjustment", "load_balance"),
      recommendationRow("rec-fuel", "2026-06-05", "fuel_protocol", "protein"), // untracked kind
    ]);
    seed("daily_health_summary", [
      summaryRow("2026-06-03", { avgHrv: 50, trainingLoad: 60 }),
      summaryRow("2026-06-04", { avgHrv: 50, trainingLoad: 60 }),
      summaryRow("2026-06-05", { avgHrv: 50, trainingLoad: 60 }), // day t
      summaryRow("2026-06-06", { avgHrv: 65, trainingLoad: 100 }), // day t+1
    ]);

    const computed = await sweepPendingOutcomeDeltas(USER);
    expect(computed).toBe(2); // only the two tracked recommendations

    const hrv = await getOrCreateOutcomeFeedback(USER, "rec-hrv");
    expect(hrv?.outcomeDelta).toBeGreaterThan(0);
    const load = await getOrCreateOutcomeFeedback(USER, "rec-load");
    expect(load?.outcomeDelta).toBeLessThan(0);
  });

  it("does not recompute recommendations that already have an outcome_delta", async () => {
    seed("recommendations", [
      recommendationRow("rec-hrv", "2026-06-05", "recovery_protocol", "hrv"),
    ]);
    seed("daily_health_summary", [
      summaryRow("2026-06-04", { avgHrv: 50 }),
      summaryRow("2026-06-05", { avgHrv: 50 }),
      summaryRow("2026-06-06", { avgHrv: 65 }),
    ]);

    const first = await sweepPendingOutcomeDeltas(USER);
    expect(first).toBe(1);
    // Second sweep is a no-op: the delta already exists.
    const second = await sweepPendingOutcomeDeltas(USER);
    expect(second).toBe(0);
  });

  it("is a no-op while day t+1 is still missing", async () => {
    seed("recommendations", [
      recommendationRow("rec-hrv", "2026-06-05", "recovery_protocol", "hrv"),
    ]);
    seed("daily_health_summary", [
      summaryRow("2026-06-04", { avgHrv: 50 }),
      summaryRow("2026-06-05", { avgHrv: 50 }), // no t+1 yet
    ]);
    expect(await sweepPendingOutcomeDeltas(USER)).toBe(0);
  });
});

describe("getOrCreateOutcomeFeedback", () => {
  it("returns null for a recommendation belonging to a different user", async () => {
    seed("recommendations", [recommendationRow("rec-1", "2026-06-01", "recovery_protocol", "hrv")]);
    const result = await getOrCreateOutcomeFeedback("someone-else", "rec-1");
    expect(result).toBeNull();
  });

  it("lazily creates an all-null feedback row when none exists yet", async () => {
    seed("recommendations", [recommendationRow("rec-1", "2026-06-05", "recovery_protocol", "hrv")]);
    seed("daily_health_summary", [summaryRow("2026-06-05", { avgHrv: 50 })]); // no t+1 yet
    const result = await getOrCreateOutcomeFeedback(USER, "rec-1");
    expect(result).not.toBeNull();
    expect(result?.adherenceStatus ?? null).toBeNull();
    expect(result?.outcomeDelta ?? null).toBeNull();
  });
});
