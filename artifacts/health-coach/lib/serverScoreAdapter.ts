// Server-score adapter.
//
// Converts the UI-facing ServerScore (array-based pillars, used by the Today
// screen) into the ScoreResult record shape that buildDailyOperatingPlan and
// the other deterministic engines expect.
//
// The server score has no per-metric breakdown, so pillar `metrics` are empty
// and driver `impact` is a stub sign (+1 / -1). The operating plan never reads
// metrics or impact magnitudes, so this lossy adapter is safe for plan building.

import type { ServerScore } from "@/hooks/useServerScore";
import type {
  PillarKey,
  PillarResult,
  ScoreCategory,
  ScoreResult,
} from "@/lib/types";

const DEFAULT_PILLAR_WEIGHT: Record<PillarKey, number> = {
  recover: 0.3,
  move: 0.25,
  fuel: 0.25,
  mind: 0.2,
};

export function serverScoreToScoreResult(ss: ServerScore): ScoreResult {
  const pillars = {} as Record<PillarKey, PillarResult>;
  for (const p of ss.pillars) {
    pillars[p.key] = {
      key: p.key,
      score: p.score,
      metrics: [],
      confidence: p.confidence ?? 1,
      dataIncomplete: p.dataIncomplete ?? false,
      weight: p.weight ?? DEFAULT_PILLAR_WEIGHT[p.key],
    };
  }
  const drivers = ss.drivers.map((d) => ({
    direction: d.direction,
    pillar: d.pillar,
    metricKey: d.metricKey,
    impact: d.direction === "positive" ? 1 : -1,
    title: d.title,
    explanation: d.explanation,
    recommendedAction: d.recommendedAction,
  }));
  const toEngineDriver = (d: ServerScore["topDriver"]) =>
    d
      ? {
          direction: d.direction,
          pillar: d.pillar,
          metricKey: d.metricKey,
          impact: d.direction === "positive" ? 1 : -1,
          title: d.title,
          explanation: d.explanation,
          recommendedAction: d.recommendedAction,
        }
      : null;
  return {
    date: new Date().toISOString().slice(0, 10),
    total: ss.total,
    category: ss.category as ScoreCategory,
    confidence: ss.confidence,
    pillars,
    drivers,
    topDriver: toEngineDriver(ss.topDriver),
    topBlocker: toEngineDriver(ss.topBlocker),
    bestNextAction: ss.bestNextAction,
    safety: {
      biologicalScoreCapped: false,
      cappedAt: null,
      recoverMovePenaltyApplied: 0,
      moveIntenseBlocked: false,
      moveCapZone: null,
      recoverPriorityBoost: false,
      notes: [],
    },
    crossPillarSignals: [],
  };
}
