// Regression tests for the periodization engine.
// Run: node --import tsx --test artifacts/health-coach/lib/periodizationEngine.test.ts

import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  buildPeriodizedPlan,
  currentPeriodizedWeek,
  currentPlanWeekNumber,
  daysToEvent,
  macroCycleProgress,
  phaseLabel,
  planStatusLine,
  sportLabel,
  sportPerformanceModel,
  volumeIndex,
  weeksRemaining,
  adaptPeriodizedSessions,
  estimateSessionLoad,
  plannedTrainingForDate,
} from "./periodizationEngine";
import type { PlannedTrainingDay } from "./periodizationEngine";
import type { DayMetrics, MoveGoal, SportType } from "./types";

// ---- minimal DayMetrics stub for tests ----
function makeDay(overrides: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: "2026-06-29",
    // Recover
    hrv: 58,
    restingHR: 52,
    sleepDuration: 440,
    sleepEfficiency: 85,
    sleepConsistency: 70,
    subjectiveRecovery: 3,
    // Move
    steps: 8200,
    activeMinutes: 45,
    trainingLoad: 80,
    mobilityMinutes: 10,
    soreness: 2,
    goalAdherence: 80,
    // Fuel
    protein: 130,
    proteinTarget: 140,
    fiber: 22,
    hydration: 2.0,
    calories: 2200,
    calorieTarget: 2400,
    mealTimingScore: 75,
    supplementAdherence: 0.8,
    weightKg: 70,
    // Mind
    stress: 2,
    mood: 3,
    focus: 3,
    breathworkDone: false,
    ...overrides,
  };
}

function makeHistory(n = 30, base: Partial<DayMetrics> = {}): DayMetrics[] {
  return Array.from({ length: n }, (_, i) => {
    const date = new Date("2026-06-29");
    date.setDate(date.getDate() - (n - 1 - i));
    return makeDay({ date: date.toISOString().slice(0, 10), ...base });
  });
}

const GOAL_STUB: Pick<MoveGoal, "level" | "daysPerWeek"> = {
  level: "Fortgeschritten",
  daysPerWeek: 3,
};

// ============================================================
// sportPerformanceModel
// ============================================================

describe("sportPerformanceModel – laufen", () => {
  const hist = makeHistory(30);
  const model = sportPerformanceModel("laufen", hist);

  it("returns sport = laufen", () => assert.equal(model.sport, "laufen"));
  it("vdot is positive", () => {
    assert.ok(model.sport === "laufen" && model.vdot > 0, "vdot must be > 0");
  });
  it("has 5 pace zones", () => {
    assert.ok(model.sport === "laufen" && model.paceZones.length === 5);
  });
  it("pace zones are in ascending pace order (Z1 slowest)", () => {
    if (model.sport !== "laufen") return;
    for (let i = 1; i < model.paceZones.length; i++) {
      assert.ok(
        model.paceZones[i].paceSecPerKm < model.paceZones[i - 1].paceSecPerKm,
        `Zone ${i + 1} should be faster than zone ${i}`,
      );
    }
  });
  it("threshold pace is within reasonable range (3:00–8:00 /km)", () => {
    if (model.sport !== "laufen") return;
    assert.ok(model.thresholdPaceSecPerKm >= 180 && model.thresholdPaceSecPerKm <= 480);
  });
});

describe("sportPerformanceModel – radfahren", () => {
  const hist = makeHistory(30);
  const model = sportPerformanceModel("radfahren", hist);

  it("returns sport = radfahren", () => assert.equal(model.sport, "radfahren"));
  it("FTP is positive and reasonable (60–500 W)", () => {
    assert.ok(model.sport === "radfahren" && model.ftp >= 60 && model.ftp <= 500);
  });
  it("has 7 power zones", () => {
    assert.ok(model.sport === "radfahren" && model.powerZones.length === 7);
  });
  it("Z4 lower bound is ~ 91 % FTP", () => {
    if (model.sport !== "radfahren") return;
    const z4 = model.powerZones.find((z) => z.zone === 4);
    assert.ok(z4 && z4.minPctFtp === 91);
  });
  it("power zones have minWatt < maxWatt for Z1–Z6", () => {
    if (model.sport !== "radfahren") return;
    for (const z of model.powerZones.filter((z) => z.zone <= 6)) {
      assert.ok(z.minWatt <= z.maxWatt, `Zone ${z.zone} minWatt must be ≤ maxWatt`);
    }
  });
});

describe("sportPerformanceModel – kraft", () => {
  const hist = makeHistory(30);
  const model = sportPerformanceModel("kraft", hist);

  it("returns sport = kraft", () => assert.equal(model.sport, "kraft"));
  it("has 6 strength zones", () => {
    assert.ok(model.sport === "kraft" && model.strengthZones.length === 6);
  });
  it("1RM % descends across zones (Maximalkraft highest)", () => {
    if (model.sport !== "kraft") return;
    for (let i = 1; i < model.strengthZones.length; i++) {
      assert.ok(
        model.strengthZones[i].pct1RM <= model.strengthZones[i - 1].pct1RM,
        `Zone ${i + 1} pct1RM should be ≤ zone ${i}`,
      );
    }
  });
});

describe("sportPerformanceModel – schwimmen", () => {
  const hist = makeHistory(30);
  const model = sportPerformanceModel("schwimmen", hist);

  it("returns sport = schwimmen", () => assert.equal(model.sport, "schwimmen"));
  it("CSS is positive m/s", () => {
    assert.ok(model.sport === "schwimmen" && model.css > 0);
  });
  it("cssSecPer100m is in reasonable range (50–200 s)", () => {
    assert.ok(model.sport === "schwimmen" && model.cssSecPer100m >= 50 && model.cssSecPer100m <= 200);
  });
  it("has 4 swim pace zones", () => {
    assert.ok(model.sport === "schwimmen" && model.paceZones.length === 4);
  });
  it("Z4 (sprint) is faster than Z1 (locker)", () => {
    if (model.sport !== "schwimmen") return;
    const z1 = model.paceZones.find((z) => z.zone === 1)!;
    const z4 = model.paceZones.find((z) => z.zone === 4)!;
    assert.ok(z4.secPer100m < z1.secPer100m);
  });
  it("SWOLF target is 28–45", () => {
    assert.ok(model.sport === "schwimmen" && model.swolfTarget >= 28 && model.swolfTarget <= 45);
  });
});

describe("sportPerformanceModel – hiit", () => {
  const hist = makeHistory(30);
  const model = sportPerformanceModel("hiit", hist, "Athlet");

  it("returns sport = hiit", () => assert.equal(model.sport, "hiit"));
  it("workSec > 0, restSec > 0", () => {
    assert.ok(model.sport === "hiit" && model.workSec > 0 && model.restSec > 0);
  });
  it("Athlet workSec ≥ Einsteiger workSec", () => {
    const histE = makeHistory(30);
    const einsteigerModel = sportPerformanceModel("hiit", histE, "Einsteiger");
    if (model.sport !== "hiit" || einsteigerModel.sport !== "hiit") return;
    assert.ok(model.workSec >= einsteigerModel.workSec);
  });
  it("recovery-gated: high soreness reduces workSec", () => {
    const histSore = makeHistory(30, { soreness: 5 });
    const soreModel = sportPerformanceModel("hiit", histSore, "Athlet");
    if (model.sport !== "hiit" || soreModel.sport !== "hiit") return;
    assert.ok(soreModel.workSec <= model.workSec);
  });
});

// ============================================================
// buildPeriodizedPlan — structure
// ============================================================

describe("buildPeriodizedPlan – structure (no targetDate, 12 weeks default)", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan("laufen", "10 km laufen", "2026-07-01", hist, GOAL_STUB);

  it("totalWeeks = 12", () => assert.equal(plan.totalWeeks, 12));
  it("has 12 week entries", () => assert.equal(plan.weeks.length, 12));
  it("sport = laufen", () => assert.equal(plan.sport, "laufen"));
  it("startDate preserved", () => assert.equal(plan.startDate, "2026-07-01"));
  it("every week has sessions", () => {
    for (const w of plan.weeks) {
      assert.ok(w.sessions.length > 0, `Week ${w.week} has no sessions`);
    }
  });
  it("week 4 is a deload week (first meso)", () => {
    const w4 = plan.weeks[3];
    assert.ok(w4.deload, "Week 4 should be deload");
    assert.equal(w4.phase, "deload");
  });
  it("week 8 is a deload week (second meso)", () => {
    const w8 = plan.weeks[7];
    assert.ok(w8.deload, "Week 8 should be deload");
  });
  it("deload weeks have lower volume than surrounding build weeks", () => {
    const w3 = plan.weeks[2];
    const w4 = plan.weeks[3];
    assert.ok(w4.targetVolumePct < w3.targetVolumePct, "Deload week volume < preceding build week");
  });
  it("no week exceeds 100 % volume", () => {
    for (const w of plan.weeks) {
      assert.ok(w.targetVolumePct <= 100, `Week ${w.week} volPct ${w.targetVolumePct} > 100`);
    }
  });
  it("meso numbers are sequential", () => {
    const mesoNums = plan.weeks.map((w) => w.meso);
    assert.ok(mesoNums[0] === 1 && mesoNums[mesoNums.length - 1] >= 2);
  });
});

describe("buildPeriodizedPlan – taper with targetDate", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan(
    "radfahren",
    "Gran Fondo",
    "2026-07-01",
    hist,
    GOAL_STUB,
    "2026-09-22", // 12 weeks later
  );

  it("last week is taper/peak", () => {
    const lastWeek = plan.weeks[plan.weeks.length - 1];
    assert.ok(lastWeek.taper || lastWeek.phase === "taper" || lastWeek.phase === "peak");
  });
  it("taper weeks have lower volume than peak build weeks", () => {
    const peakBuild = plan.weeks.filter((w) => !w.taper && !w.deload);
    const taperWeeks = plan.weeks.filter((w) => w.taper);
    if (peakBuild.length === 0 || taperWeeks.length === 0) return;
    const maxBuild = Math.max(...peakBuild.map((w) => w.targetVolumePct));
    const minTaper = Math.min(...taperWeeks.map((w) => w.targetVolumePct));
    assert.ok(minTaper < maxBuild, "Taper weeks must have lower volume than peak build");
  });
  it("plan has a targetDate", () => assert.equal(plan.targetDate, "2026-09-22"));
});

describe("buildPeriodizedPlan – short plan (4 weeks)", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan(
    "kraft",
    "Hypertrophie",
    "2026-07-01",
    hist,
    GOAL_STUB,
    "2026-07-29", // ~4 weeks
  );

  it("totalWeeks clipped to 4", () => assert.ok(plan.totalWeeks >= 4 && plan.totalWeeks <= 5));
  it("still produces valid week entries", () => assert.ok(plan.weeks.length >= 4));
});

describe("buildPeriodizedPlan – daysPerWeek respected", () => {
  const hist = makeHistory(30);

  it("daysPerWeek=2 → max 2 sessions per week", () => {
    const plan = buildPeriodizedPlan("schwimmen", "1500m", "2026-07-01", hist, { level: "Einsteiger", daysPerWeek: 2 });
    for (const w of plan.weeks) {
      assert.ok(w.sessions.length <= 2, `Week ${w.week} has ${w.sessions.length} sessions > 2`);
    }
  });
  it("daysPerWeek=5 → max 5 sessions per week", () => {
    const plan = buildPeriodizedPlan("laufen", "Marathon", "2026-07-01", hist, { level: "Athlet", daysPerWeek: 5 });
    for (const w of plan.weeks) {
      assert.ok(w.sessions.length <= 5, `Week ${w.week} has ${w.sessions.length} sessions > 5`);
    }
  });
});

// ============================================================
// Plan status helpers
// ============================================================

describe("currentPlanWeekNumber", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan("hiit", "Kondition", "2026-07-01", hist, GOAL_STUB);

  it("returns 0 for date before start", () => {
    assert.equal(currentPlanWeekNumber(plan, "2026-06-25"), 0);
  });
  it("returns 1 for start date", () => {
    assert.equal(currentPlanWeekNumber(plan, "2026-07-01"), 1);
  });
  it("returns 2 for 8 days after start", () => {
    assert.equal(currentPlanWeekNumber(plan, "2026-07-09"), 2);
  });
  it("returns > totalWeeks (not clamped) for dates past plan end", () => {
    const wn = currentPlanWeekNumber(plan, "2099-01-01");
    assert.ok(wn > plan.totalWeeks, `expected > ${plan.totalWeeks}, got ${wn}`);
  });
});

describe("currentPeriodizedWeek", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan("laufen", "10k", "2026-07-01", hist, GOAL_STUB);

  it("returns correct week for start", () => {
    const week = currentPeriodizedWeek(plan, "2026-07-01");
    assert.ok(week && week.week === 1);
  });
  it("returns null for overrun", () => {
    const week = currentPeriodizedWeek(plan, "2030-01-01");
    assert.ok(week === null || week.week === plan.totalWeeks);
  });
});

describe("daysToEvent", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan("schwimmen", "1500m", "2026-07-01", hist, GOAL_STUB, "2026-10-01");

  it("returns positive days before event", () => {
    assert.ok(daysToEvent(plan, "2026-07-01") > 0);
  });
  it("returns 0 for date on event day", () => {
    assert.equal(daysToEvent(plan, "2026-10-01"), 0);
  });
  it("returns 0 for date after event", () => {
    assert.equal(daysToEvent(plan, "2026-10-10"), 0);
  });
});

describe("weeksRemaining", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan("kraft", "Maximalkraft", "2026-07-01", hist, GOAL_STUB);

  it("full remaining at start", () => {
    assert.equal(weeksRemaining(plan, "2026-07-01"), plan.totalWeeks);
  });
  it("decreases each week", () => {
    const w1 = weeksRemaining(plan, "2026-07-01");
    const w3 = weeksRemaining(plan, "2026-07-15");
    assert.ok(w3 < w1);
  });
});

describe("macroCycleProgress", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan("hiit", "Fettverbrennung", "2026-07-01", hist, GOAL_STUB);

  it("0–100 range", () => {
    const p = macroCycleProgress(plan, "2026-07-15");
    assert.ok(p >= 0 && p <= 100);
  });
  it("later date = higher progress", () => {
    const early = macroCycleProgress(plan, "2026-07-05");
    const late  = macroCycleProgress(plan, "2026-08-15");
    assert.ok(late > early);
  });
});

describe("volumeIndex", () => {
  it("100 % → 1.0", () => assert.equal(volumeIndex(100), 1));
  it("60 % → 0.6", () => assert.equal(volumeIndex(60), 0.6));
  it("clamped to 0–1", () => {
    assert.equal(volumeIndex(0), 0);
    assert.equal(volumeIndex(150), 1);
  });
});

describe("phaseLabel + sportLabel", () => {
  it("phaseLabel aufbau", () => assert.equal(phaseLabel("aufbau"), "Aufbau"));
  it("phaseLabel deload", () => assert.equal(phaseLabel("deload"), "Deload"));
  it("sportLabel laufen", () => assert.equal(sportLabel("laufen"), "Laufen"));
  it("sportLabel hiit",   () => assert.equal(sportLabel("hiit"),   "HIIT / Functional"));
});

describe("planStatusLine", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan("laufen", "10k", "2026-07-01", hist, GOAL_STUB);

  it("returns non-empty string for active plan", () => {
    const line = planStatusLine(plan, "2026-07-10");
    assert.ok(line.length > 0);
  });
  it("contains week number", () => {
    const line = planStatusLine(plan, "2026-07-10");
    assert.ok(line.includes("Woche"));
  });
});

// ============================================================
// Cross-sport: all sports produce valid plans
// ============================================================

describe("all sports produce valid plans", () => {
  const sports: SportType[] = ["laufen", "radfahren", "kraft", "schwimmen", "hiit"];
  const hist = makeHistory(30);

  for (const sport of sports) {
    it(`${sport}: plan has 12 weeks with sessions`, () => {
      const plan = buildPeriodizedPlan(sport, `${sport} Ziel`, "2026-07-01", hist, GOAL_STUB);
      assert.equal(plan.totalWeeks, 12);
      assert.equal(plan.weeks.length, 12);
      assert.ok(plan.weeks.every((w) => w.sessions.length > 0));
      assert.equal(plan.sport, sport);
      assert.ok(plan.id.length > 0);
    });
  }
});

// ============================================================
// DETERMINISM — same inputs → same plan id and structure
// ============================================================

describe("determinism: same inputs always produce identical plan", () => {
  const hist = makeHistory(30);

  it("plan id is stable across two calls with same inputs", () => {
    const a = buildPeriodizedPlan("laufen", "10k", "2026-07-01", hist, GOAL_STUB);
    const b = buildPeriodizedPlan("laufen", "10k", "2026-07-01", hist, GOAL_STUB);
    assert.equal(a.id, b.id, "plan ids must match for identical inputs");
  });

  it("week structure is identical across two calls", () => {
    const a = buildPeriodizedPlan("radfahren", "FTP steigern", "2026-08-01", hist, GOAL_STUB);
    const b = buildPeriodizedPlan("radfahren", "FTP steigern", "2026-08-01", hist, GOAL_STUB);
    assert.deepEqual(
      a.weeks.map((w) => ({ week: w.week, phase: w.phase, vol: w.targetVolumePct, deload: w.deload })),
      b.weeks.map((w) => ({ week: w.week, phase: w.phase, vol: w.targetVolumePct, deload: w.deload })),
    );
  });

  it("different sport → different plan id", () => {
    const a = buildPeriodizedPlan("laufen",    "Ziel", "2026-07-01", hist, GOAL_STUB);
    const b = buildPeriodizedPlan("radfahren", "Ziel", "2026-07-01", hist, GOAL_STUB);
    assert.notEqual(a.id, b.id);
  });

  it("different startDate → different plan id", () => {
    const a = buildPeriodizedPlan("laufen", "10k", "2026-07-01", hist, GOAL_STUB);
    const b = buildPeriodizedPlan("laufen", "10k", "2026-08-01", hist, GOAL_STUB);
    assert.notEqual(a.id, b.id);
  });
});

// ============================================================
// PLAN LIFECYCLE / COMPLETION
// ============================================================

describe("plan lifecycle: before start / active / completed", () => {
  const hist = makeHistory(30);
  // 12-week plan starting 2026-07-01 → ends 2026-09-22
  const plan = buildPeriodizedPlan("laufen", "10k", "2026-07-01", hist, GOAL_STUB);

  it("currentPlanWeekNumber = 0 before start", () => {
    assert.equal(currentPlanWeekNumber(plan, "2026-06-30"), 0);
  });

  it("currentPlanWeekNumber = 1 on day 0 (start)", () => {
    assert.equal(currentPlanWeekNumber(plan, "2026-07-01"), 1);
  });

  it("currentPlanWeekNumber = 12 on last day of plan", () => {
    // last day = startDate + (totalWeeks * 7 - 1) days
    assert.equal(currentPlanWeekNumber(plan, "2026-09-21"), 12);
  });

  it("currentPlanWeekNumber > totalWeeks (not clamped) after plan ends", () => {
    const wn = currentPlanWeekNumber(plan, "2026-09-29"); // 1 week past end
    assert.ok(wn > plan.totalWeeks, `expected > ${plan.totalWeeks}, got ${wn}`);
  });

  it("currentPeriodizedWeek returns null after plan ends", () => {
    assert.equal(currentPeriodizedWeek(plan, "2026-09-29"), null);
  });

  it("weeksRemaining = 0 after plan ends", () => {
    assert.equal(weeksRemaining(plan, "2026-09-29"), 0);
  });

  it("planStatusLine returns 'Plan abgeschlossen' after plan ends", () => {
    const line = planStatusLine(plan, "2026-09-29");
    assert.ok(line.includes("abgeschlossen"), `expected 'abgeschlossen' in: "${line}"`);
  });

  it("macroCycleProgress = 100 after plan ends", () => {
    assert.equal(macroCycleProgress(plan, "2026-09-29"), 100);
  });
});

// ============================================================
// RECOVERY CALIBRATION — adaptPeriodizedSessions
// ============================================================

describe("adaptPeriodizedSessions: recovery calibration", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan("laufen", "10k", "2026-07-01", hist, GOAL_STUB);
  const activeWeek = plan.weeks.find((w) => w.phase === "entwicklung") ?? plan.weeks[1];

  it("maintain + good recovery returns sessions unchanged", () => {
    const out = adaptPeriodizedSessions(activeWeek.sessions, "maintain", 75);
    assert.deepEqual(out, activeWeek.sessions);
  });

  it("reduce: high-intensity sessions get shorter duration", () => {
    const highSessions = activeWeek.sessions.filter((s) =>
      /zone\s*(4|5)|intervall|vo2max/i.test(s.intensityLabel + " " + s.kind),
    );
    if (highSessions.length === 0) return; // no high-intensity sessions in this week — skip
    const out = adaptPeriodizedSessions(activeWeek.sessions, "reduce", 30);
    const outHigh = out.filter((s) =>
      /zone\s*(4|5)|intervall|vo2max/i.test(s.kind),
    );
    outHigh.forEach((s, i) => {
      assert.ok(
        s.durationMin <= Math.round(highSessions[i].durationMin * 0.8) + 1,
        `reduced session durationMin (${s.durationMin}) should be ≤ 80% of original (${highSessions[i].durationMin})`,
      );
    });
  });

  it("reduce: high-intensity sessions carry a warning note", () => {
    const out = adaptPeriodizedSessions(activeWeek.sessions, "reduce", 30);
    // At least one session (if high-intensity exists) should have ⚠ in note
    const hasWarning = out.some((s) => s.note.startsWith("⚠"));
    const hasHighIntensity = activeWeek.sessions.some((s) =>
      /zone\s*(4|5)|intervall|vo2max/i.test(s.intensityLabel + " " + s.kind),
    );
    if (hasHighIntensity) {
      assert.ok(hasWarning, "expected a warning note on at least one session");
    }
  });

  it("score is NOT modified by adaptPeriodizedSessions (no score export)", () => {
    // Verify the function only returns PeriodizedSession[] without touching score
    const out = adaptPeriodizedSessions(activeWeek.sessions, "reduce", 20);
    assert.ok(Array.isArray(out), "output must be an array");
    out.forEach((s) => {
      assert.ok(!("score" in s), "sessions must not have a score property");
    });
  });

  it("sessions count is preserved after calibration", () => {
    const out = adaptPeriodizedSessions(activeWeek.sessions, "reduce", 20);
    assert.equal(out.length, activeWeek.sessions.length);
  });
});

// ============================================================
// Planned-load estimation (forward-looking Fuel framing)
// ============================================================

describe("estimateSessionLoad", () => {
  it("hard intensity (Zone 4–5 / intervals) scores high per minute", () => {
    const hard = estimateSessionLoad(40, "Zone 4–5 intervall");
    const easy = estimateSessionLoad(40, "Zone 1–2 easy");
    assert.ok(hard > easy, `expected hard (${hard}) > easy (${easy})`);
    assert.ok(hard >= 120, `expected hard >= 120, got ${hard}`);
  });

  it("rest/recovery work scores in the light band", () => {
    const rec = estimateSessionLoad(30, "Z1 recovery");
    assert.ok(rec < 70, `expected recovery < 70, got ${rec}`);
  });

  it("maximalkraft is treated as high intensity (not generic kraft)", () => {
    const max = estimateSessionLoad(50, "Maximalkraft (88–95 % 1RM) legs");
    const hyp = estimateSessionLoad(50, "Hypertrophie (70–80 % 1RM) push");
    assert.ok(max > hyp, `expected max (${max}) > hypertrophy (${hyp})`);
  });

  it("is deterministic and clamped to 0–220", () => {
    const a = estimateSessionLoad(120, "Zone 5 sprint");
    const b = estimateSessionLoad(120, "Zone 5 sprint");
    assert.equal(a, b);
    assert.ok(a <= 220, `expected <= 220, got ${a}`);
    assert.equal(estimateSessionLoad(0, "Zone 4–5"), 0);
  });
});

describe("plannedTrainingForDate", () => {
  const hist = makeHistory(30);
  const plan = buildPeriodizedPlan("laufen", "10k", "2026-07-01", hist, {
    level: "Fortgeschritten",
    daysPerWeek: 5,
  });

  it("returns a session with a positive load on a scheduled training day", () => {
    // Find a date in week 1 that has a session.
    let found: PlannedTrainingDay | null = null;
    for (let d = 0; d < 7; d++) {
      const iso = `2026-07-0${d + 1}`;
      const res = plannedTrainingForDate(plan, iso);
      if (res.hasSession) {
        found = res;
        break;
      }
    }
    assert.ok(found, "expected at least one scheduled session in week 1");
    assert.ok(found!.hasSession);
    assert.ok(found!.load > 0, `expected load > 0, got ${found!.load}`);
  });

  it("returns a rest day (load 0) for dates outside the plan range", () => {
    const res = plannedTrainingForDate(plan, "2026-06-25"); // before start
    assert.equal(res.hasSession, false);
    assert.equal(res.load, 0);
    assert.equal(res.title, "Rest-Tag");
  });

  it("is deterministic for the same date", () => {
    const a = plannedTrainingForDate(plan, "2026-07-02");
    const b = plannedTrainingForDate(plan, "2026-07-02");
    assert.deepEqual(a, b);
  });
});
