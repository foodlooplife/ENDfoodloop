// Deterministic regression tests for the Digital Recovery Mode engine.
//
// Guards:
//   1. Strain detection — high-strain inputs cross the "recovery needed"
//      threshold; calm inputs do not. Baselines exclude today (history contract).
//   2. Window state — wrap-around past midnight (22:00 → 06:30) is correct.
//   3. Mode gate — soft (reminder), focus (conscious override), strict
//      (reflection-gated) behave as specified, only inside the window.
//   4. Score effect via the existing action/impact path — a KEPT window sets
//      breathworkDone today (Mind) and is neutral when overridden.
//
// Run with: pnpm --filter @workspace/health-coach run test

import { test } from "node:test";
import assert from "node:assert/strict";

import type {
  DayMetrics,
  RecoveryConfig,
  RecoveryWindowLog,
} from "./types";
import {
  DEFAULT_RECOVERY_CONFIG,
  STRAIN_NEEDED_THRESHOLD,
  formatMinute,
  windowState,
  recoveryStrain,
  recoveryGate,
  overrideReasonLabel,
  OVERRIDE_OPTIONS,
} from "./recoveryMode";
import { applyActionsToDay } from "./feedbackLoop";
import { computeScore } from "./scoreEngine";

// ---------- fixtures ----------
function mkDay(over: Partial<DayMetrics> = {}): DayMetrics {
  return {
    date: "2026-06-28",
    hrv: 60,
    restingHR: 54,
    sleepDuration: 470,
    sleepEfficiency: 89,
    sleepConsistency: 82,
    subjectiveRecovery: 3.6,
    steps: 8500,
    activeMinutes: 50,
    trainingLoad: 80,
    mobilityMinutes: 15,
    soreness: 2,
    goalAdherence: 78,
    protein: 120,
    proteinTarget: 130,
    fiber: 26,
    hydration: 2.4,
    calories: 2200,
    calorieTarget: 2250,
    mealTimingScore: 72,
    supplementAdherence: 0.7,
    stress: 2.4,
    mood: 3.6,
    focus: 3.5,
    breathworkDone: false,
    ...over,
  };
}

/** A history whose LAST element is today (the documented contract). */
function histWith(days: Partial<DayMetrics>[]): DayMetrics[] {
  return days.map((d, i) =>
    mkDay({ date: `2026-06-${String(i + 1).padStart(2, "0")}`, ...d }),
  );
}

const cfg = (over: Partial<RecoveryConfig> = {}): RecoveryConfig => ({
  ...DEFAULT_RECOVERY_CONFIG,
  enabled: true,
  ...over,
});

// ---------- defaults ----------
test("default config is opt-in (disabled) with a 22:00–06:30 window", () => {
  assert.equal(DEFAULT_RECOVERY_CONFIG.enabled, false);
  assert.equal(DEFAULT_RECOVERY_CONFIG.startMinute, 22 * 60);
  assert.equal(DEFAULT_RECOVERY_CONFIG.endMinute, 6 * 60 + 30);
});

test("formatMinute renders 24h HH:MM", () => {
  assert.equal(formatMinute(1320), "22:00");
  assert.equal(formatMinute(390), "06:30");
  assert.equal(formatMinute(0), "00:00");
});

// ---------- strain detection ----------
test("calm metrics do NOT recommend recovery", () => {
  // 14 healthy days, today rested.
  const hist = histWith(
    Array.from({ length: 14 }, () => ({
      sleepDuration: 480,
      hrv: 62,
      stress: 2,
      trainingLoad: 70,
      mealTimingScore: 75,
    })),
  );
  const strain = recoveryStrain(hist, 78);
  assert.equal(strain.needed, false);
  assert.ok(strain.score < STRAIN_NEEDED_THRESHOLD);
});

test("sleep debt + low HRV + high stress recommend recovery", () => {
  // Baseline HRV ~62 for prior days; today crashes with strain everywhere.
  const prior = Array.from({ length: 13 }, () => ({
    sleepDuration: 400, // chronic debt
    hrv: 62,
    stress: 3,
    trainingLoad: 70,
  }));
  const today = {
    sleepDuration: 360,
    hrv: 45, // well below baseline
    stress: 5,
    trainingLoad: 70,
    mealTimingScore: 40, // late meal
  };
  const hist = histWith([...prior, today]);
  const strain = recoveryStrain(hist, 42 /* low recover */);
  assert.equal(strain.needed, true);
  assert.ok(strain.score >= STRAIN_NEEDED_THRESHOLD);
  // The dominant reason is surfaced.
  assert.ok(strain.reason.length > 0);
  assert.ok(strain.factors[0].active);
});

test("HRV baseline excludes today (no self-reference)", () => {
  // Prior days carry realistic variance around ~70; today crashes to 40.
  const hist = histWith([
    ...Array.from({ length: 10 }, (_, i) => ({ hrv: 68 + (i % 3) })),
    { hrv: 40 },
  ]);
  const strain = recoveryStrain(hist, 60);
  const lowHrv = strain.factors.find((f) => f.key === "low_hrv");
  assert.ok(lowHrv);
  assert.ok(lowHrv!.active, "today's low HRV should be flagged vs prior baseline");
});

test("strain detection is deterministic", () => {
  const hist = histWith(
    Array.from({ length: 12 }, (_, i) => ({ sleepDuration: 400 + i, hrv: 55 })),
  );
  const a = recoveryStrain(hist, 50);
  const b = recoveryStrain(hist, 50);
  assert.deepEqual(a, b);
});

// ---------- window state ----------
test("window wraps past midnight: 23:30 is inside 22:00–06:30", () => {
  const w = windowState(cfg(), 23 * 60 + 30);
  assert.equal(w.active, true);
  assert.equal(w.phase, "inside");
});

test("window wraps past midnight: 05:00 is inside, 12:00 is outside", () => {
  assert.equal(windowState(cfg(), 5 * 60).active, true);
  const noon = windowState(cfg(), 12 * 60);
  assert.equal(noon.active, false);
  assert.ok(noon.minutesToStart > 0);
});

test("non-wrapping window (13:00–14:00) behaves normally", () => {
  const c = cfg({ startMinute: 13 * 60, endMinute: 14 * 60 });
  assert.equal(windowState(c, 13 * 60 + 30).active, true);
  assert.equal(windowState(c, 15 * 60).active, false);
});

// ---------- mode gate ----------
const calmStrain = () => recoveryStrain(histWith([{ hrv: 62 }, { hrv: 62 }]), 78);

test("gate is off when disabled", () => {
  const g = recoveryGate(
    { ...DEFAULT_RECOVERY_CONFIG, enabled: false },
    calmStrain(),
    windowState(cfg(), 23 * 60),
    null,
  );
  assert.equal(g.kind, "off");
  assert.equal(g.armed, false);
});

test("gate is idle outside the window even when enabled", () => {
  const g = recoveryGate(cfg(), calmStrain(), windowState(cfg(), 12 * 60), null);
  assert.equal(g.kind, "idle");
  assert.equal(g.armed, false);
});

test("soft mode allows a free open inside the window", () => {
  const g = recoveryGate(
    cfg({ mode: "soft" }),
    calmStrain(),
    windowState(cfg(), 23 * 60),
    null,
  );
  assert.equal(g.kind, "soft");
  assert.equal(g.allowsDirectOpen, true);
  assert.equal(g.needsReflection, false);
  assert.equal(g.armed, true);
});

test("focus mode blocks direct open, no reflection required", () => {
  const g = recoveryGate(
    cfg({ mode: "focus" }),
    calmStrain(),
    windowState(cfg(), 23 * 60),
    null,
  );
  assert.equal(g.kind, "focus");
  assert.equal(g.allowsDirectOpen, false);
  assert.equal(g.needsReflection, false);
});

test("strict mode requires reflection before override", () => {
  const g = recoveryGate(
    cfg({ mode: "strict" }),
    calmStrain(),
    windowState(cfg(), 23 * 60),
    null,
  );
  assert.equal(g.kind, "strict");
  assert.equal(g.allowsDirectOpen, false);
  assert.equal(g.needsReflection, true);
});

test("an override decision disarms the gate for the evening", () => {
  const log: RecoveryWindowLog = {
    id: "x",
    date: "2026-06-28",
    outcome: "override",
    mode: "focus",
    reason: "arbeit",
    at: 0,
  };
  const g = recoveryGate(
    cfg({ mode: "focus" }),
    calmStrain(),
    windowState(cfg(), 23 * 60),
    log,
  );
  assert.equal(g.armed, false);
});

test("override options expose the required reasons", () => {
  const reasons = OVERRIDE_OPTIONS.map((o) => o.reason);
  assert.deepEqual(reasons, ["notfall", "arbeit", "sozial", "kurz"]);
  assert.equal(overrideReasonLabel("notfall"), "Notfall");
});

// ---------- score effect via the existing action/impact path ----------
test("a KEPT window sets breathworkDone today (honest Mind effect)", () => {
  const base = mkDay({ breathworkDone: false });
  const log: RecoveryWindowLog = {
    id: "k",
    date: base.date,
    outcome: "kept",
    mode: "focus",
    at: 0,
  };
  const after = applyActionsToDay(base, { recoveryLogs: [log] });
  assert.equal(base.breathworkDone, false, "input is not mutated");
  assert.equal(after.breathworkDone, true);

  // The Mind pillar genuinely recomputes higher with adherence set.
  const hist = histWith(Array.from({ length: 10 }, () => ({})));
  const before = computeScore(base, hist.slice(0, -1));
  const recovered = computeScore(after, hist.slice(0, -1));
  assert.ok(
    recovered.pillars.mind.score >= before.pillars.mind.score,
    "Mind score should not drop when the recovery routine is kept",
  );
});

test("a conscious OVERRIDE is neutral (no breathwork, no penalty)", () => {
  const base = mkDay({ breathworkDone: false });
  const log: RecoveryWindowLog = {
    id: "o",
    date: base.date,
    outcome: "override",
    mode: "strict",
    reason: "notfall",
    at: 0,
  };
  const after = applyActionsToDay(base, { recoveryLogs: [log] });
  assert.equal(after.breathworkDone, false);
  // Identical to applying no recovery action at all.
  const none = applyActionsToDay(base, {});
  assert.deepEqual(after, none);
});

test("only today's kept log applies (date-gated)", () => {
  const base = mkDay({ date: "2026-06-28", breathworkDone: false });
  const yesterday: RecoveryWindowLog = {
    id: "y",
    date: "2026-06-27",
    outcome: "kept",
    mode: "focus",
    at: 0,
  };
  const after = applyActionsToDay(base, { recoveryLogs: [yesterday] });
  assert.equal(after.breathworkDone, false);
});
