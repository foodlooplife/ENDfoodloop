// Kap. 12 — Outcome-Feedback-Loop: outcome_delta for high-frequency
// recommendation types (Recovery Protocol, Move-Anpassung).
//
// outcome_delta = state(t+1) - expected_state_without_action(t+1)
//
// "expected_state_without_action" is deliberately the SAME deterministic
// baseline the score engine already computes for that metric (the mean of
// the prior history window used when the recommendation was generated for
// day t) — no new model, just a documented re-use of the existing baseline
// machinery so the delta is explainable and reproducible.
//
// Positive delta = the day after the action, the metric looked BETTER than
// what the deterministic baseline would have expected. Negative = worse.
// This never feeds back into the score itself — it is a read-only signal for
// evaluating recommendation quality (see api-server outcomeFeedback lib).

import { DayMetrics, PillarKey } from "./types";

function mean(a: number[]): number {
  return a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0;
}

function round(v: number, d = 2): number {
  const f = 10 ** d;
  return Math.round(v * f) / f;
}

export interface OutcomeTrackedMetricConfig {
  pillar: Extract<PillarKey, "recover" | "move">;
  label: string;
  higherIsBetter: boolean;
  extract: (d: DayMetrics) => number;
}

/**
 * Metric keys eligible for outcome-delta tracking (Kap. 12 step 3 scope:
 * Recovery Protocol + Move-Anpassung only). Keys mirror the metricKey
 * vocabulary already used in recommendations.ts (EFFORT_BY_METRIC / WHAT_EXACTLY).
 */
export const OUTCOME_TRACKED_METRICS: Record<string, OutcomeTrackedMetricConfig> = {
  hrv: { pillar: "recover", label: "HRV", higherIsBetter: true, extract: (d) => d.hrv },
  resting_hr: {
    pillar: "recover",
    label: "Ruhepuls",
    higherIsBetter: false,
    extract: (d) => d.restingHR,
  },
  sleep_duration: {
    pillar: "recover",
    label: "Schlafdauer",
    higherIsBetter: true,
    extract: (d) => d.sleepDuration,
  },
  load_balance: {
    pillar: "move",
    label: "Trainingslast",
    higherIsBetter: false,
    extract: (d) => d.trainingLoad,
  },
  acwr: {
    pillar: "move",
    label: "Belastungsverhältnis",
    higherIsBetter: false,
    extract: (d) => d.trainingLoad,
  },
};

/** True for the recommendation kinds Kap. 12 step 3 targets. */
export function isOutcomeTrackedKind(
  kind: "recovery_protocol" | "plan_adjustment" | string,
): boolean {
  return kind === "recovery_protocol" || kind === "plan_adjustment";
}

export interface OutcomeDeltaResult {
  metricKey: string;
  expectedBaseline: number;
  actualValue: number;
  /** Positive = better than the deterministic no-action expectation. */
  delta: number;
}

/**
 * Pure, deterministic outcome-delta computation.
 *
 * @param metricKey            One of OUTCOME_TRACKED_METRICS' keys.
 * @param baselineHistory      The SAME prior-day history window used to score
 *                             day t (excludes t and t+1) — i.e. what the
 *                             engine already treats as "expected without action".
 * @param nextDay               Day t+1's actual metrics.
 */
export function computeOutcomeDelta(
  metricKey: string,
  baselineHistory: DayMetrics[],
  nextDay: DayMetrics,
): OutcomeDeltaResult | null {
  const cfg = OUTCOME_TRACKED_METRICS[metricKey];
  if (!cfg) return null;

  const expectedBaseline = mean(baselineHistory.map(cfg.extract));
  const actualValue = cfg.extract(nextDay);
  const raw = actualValue - expectedBaseline;
  const delta = cfg.higherIsBetter ? raw : -raw;

  return {
    metricKey,
    expectedBaseline: round(expectedBaseline),
    actualValue: round(actualValue),
    delta: round(delta),
  };
}
