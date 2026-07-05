import { useMemo } from "react";
import { useAuth } from "@clerk/expo";
import {
  useGetScoreExplanation,
  useListScoreHistory,
  useListRecommendationsToday,
  useListHealthConnections,
  getGetScoreExplanationQueryKey,
  getListScoreHistoryQueryKey,
  getListRecommendationsTodayQueryKey,
  getListHealthConnectionsQueryKey,
  type ScoreExplanation,
} from "@workspace/api-client-react";

import { useFoodLoop } from "@/context/FoodLoopContext";
import { buildScoreSeries, PILLAR_META } from "@/lib/scoreEngine";
import type { PillarKey, Recommendation, ScoreResult } from "@/lib/types";

/** UI-facing, source-agnostic score shape. */
export interface ServerScorePillar {
  key: PillarKey;
  label: string;
  score: number;
  weight: number;
  confidence?: number;
  dataIncomplete?: boolean;
}

export interface ServerScoreDriver {
  direction: "positive" | "negative";
  pillar: PillarKey;
  metricKey: string;
  title: string;
  explanation: string;
  recommendedAction?: string;
}

export interface ServerScore {
  /** Whether the data is served from the backend or the offline demo. */
  source: "server" | "demo";
  loading: boolean;
  /** True when the server returned an error and we fell back to demo. */
  error: boolean;
  /** Retry function — triggers a fresh fetch when called. No-op in demo mode. */
  retry: () => void;
  /**
   * True when a provider was just disconnected but the replacement provider's
   * first import has not arrived yet. The score may be transiently low during
   * this window — UIs should show a "syncing" indicator instead of the value.
   */
  pendingProviderSwitch: boolean;
  total: number;
  category: string;
  categoryLabel: string;
  interpretation: string;
  confidence: number;
  pillars: ServerScorePillar[];
  drivers: ServerScoreDriver[];
  /** date -> total trend series (ascending). */
  trend: { date: string; total: number }[];
  recommendations: {
    id: string;
    title: string;
    reason: string;
    category: string;
    priority: number;
    completed: boolean;
  }[];
  topDriver: ServerScoreDriver | null;
  topBlocker: ServerScoreDriver | null;
  bestNextAction: string;
}

const REQUIRED_PILLAR_KEYS: PillarKey[] = ["recover", "move", "fuel", "mind"];

/** True only when the server returned a score for every pillar the UI renders. */
function hasAllPillars(pillars: ServerScorePillar[]): boolean {
  const present = new Set(pillars.map((p) => p.key));
  return REQUIRED_PILLAR_KEYS.every((k) => present.has(k));
}

function toServerDriver(d: ScoreExplanation["drivers"][number]): ServerScoreDriver {
  return {
    direction: d.direction,
    pillar: d.pillar as PillarKey,
    metricKey: d.metricKey,
    title: d.title,
    explanation: d.explanation,
    recommendedAction: d.recommendedAction ?? undefined,
  };
}

function fromExplanation(exp: ScoreExplanation): {
  pillars: ServerScorePillar[];
  drivers: ServerScoreDriver[];
} {
  return {
    pillars: exp.pillars.map((p) => ({
      key: p.key as PillarKey,
      label: p.label,
      score: p.score,
      weight: p.weight,
      confidence: p.confidence,
      dataIncomplete: p.dataIncomplete,
    })),
    drivers: exp.drivers.map(toServerDriver),
  };
}

function demoShape(
  score: ScoreResult,
  trend: { date: string; total: number }[],
  recommendations: Recommendation[],
  opts: { loading?: boolean; error?: boolean; retry?: () => void; pendingProviderSwitch?: boolean } = {},
): ServerScore {
  return {
    source: "demo",
    loading: opts.loading ?? false,
    error: opts.error ?? false,
    retry: opts.retry ?? (() => {}),
    pendingProviderSwitch: opts.pendingProviderSwitch ?? false,
    total: score.total,
    category: score.category,
    categoryLabel: score.category,
    interpretation: "",
    confidence: score.confidence,
    pillars: (Object.keys(score.pillars) as PillarKey[]).map((k) => ({
      key: k,
      label: PILLAR_META[k].label,
      score: score.pillars[k].score,
      weight: score.pillars[k].weight,
      confidence: score.pillars[k].confidence,
      dataIncomplete: score.pillars[k].dataIncomplete,
    })),
    drivers: score.drivers.map((d) => ({
      direction: d.direction,
      pillar: d.pillar,
      metricKey: d.metricKey,
      title: d.title,
      explanation: d.explanation,
      recommendedAction: d.recommendedAction,
    })),
    trend,
    recommendations: recommendations.map((r) => ({
      id: r.id,
      title: r.title,
      reason: r.reason,
      category: r.type,
      priority: r.priority,
      completed: false,
    })),
    topDriver: score.topDriver
      ? {
          direction: score.topDriver.direction,
          pillar: score.topDriver.pillar,
          metricKey: score.topDriver.metricKey,
          title: score.topDriver.title,
          explanation: score.topDriver.explanation,
          recommendedAction: score.topDriver.recommendedAction,
        }
      : null,
    topBlocker: score.topBlocker
      ? {
          direction: score.topBlocker.direction,
          pillar: score.topBlocker.pillar,
          metricKey: score.topBlocker.metricKey,
          title: score.topBlocker.title,
          explanation: score.topBlocker.explanation,
          recommendedAction: score.topBlocker.recommendedAction,
        }
      : null,
    bestNextAction: score.bestNextAction,
  };
}

/**
 * Source-agnostic Biological Score: backend-computed when signed in (the
 * deterministic engine runs server-side over imported health data), otherwise
 * the identical offline demo computation from FoodLoopContext. Both paths use
 * the same `@workspace/score-engine`, so the score never drifts.
 */
export function useServerScore(): ServerScore {
  const { isSignedIn } = useAuth();
  const demo = useFoodLoop();
  const enabled = !!isSignedIn;

  const explanationQ = useGetScoreExplanation(undefined, {
    query: { enabled, queryKey: getGetScoreExplanationQueryKey() },
  });
  const historyQ = useListScoreHistory(undefined, {
    query: { enabled, queryKey: getListScoreHistoryQueryKey() },
  });
  const recsQ = useListRecommendationsToday(undefined, {
    query: { enabled, queryKey: getListRecommendationsTodayQueryKey() },
  });
  // Used only to detect the pending-provider-switch window; the query is
  // already cached by useWearableConnect so this is a near-zero-cost read.
  const connectionsQ = useListHealthConnections({
    query: { enabled, queryKey: getListHealthConnectionsQueryKey() },
  });

  const demoTrend = useMemo(
    () => buildScoreSeries(demo.history, 30),
    [demo.history],
  );

  return useMemo<ServerScore>(() => {
    const exp = explanationQ.data;
    const isLoading = enabled && (explanationQ.isLoading || historyQ.isLoading || recsQ.isLoading);
    const isError = enabled && explanationQ.isError;
    const retry = () => { void explanationQ.refetch(); };

    // True when a provider was disconnected but a replacement hasn't finished
    // importing yet — the score may be transiently low during this window.
    const pendingProviderSwitch =
      enabled && (connectionsQ.data ?? []).some((c) => c.pendingProviderSwitch === true);

    if (enabled && exp) {
      const { pillars, drivers } = fromExplanation(exp);
      if (!hasAllPillars(pillars)) {
        // Server resolved with an incomplete pillar set (cold-start race or a
        // partial/500 payload). Switching to "server" here would render an orb
        // and pillar rows full of 0s. Stay on the deterministic demo data and
        // warn instead of silently showing a wrong score.
        console.warn(
          "[useServerScore] server explanation missing pillar keys; staying on demo. got:",
          pillars.map((p) => p.key),
        );
        return demoShape(demo.score, demoTrend, demo.recommendations, { loading: isLoading, error: false, retry, pendingProviderSwitch });
      }
      return {
        source: "server",
        loading: isLoading,
        error: false,
        retry,
        pendingProviderSwitch,
        total: exp.total,
        category: exp.category,
        categoryLabel: exp.categoryLabel,
        interpretation: exp.interpretation,
        confidence: exp.confidence,
        pillars,
        drivers,
        trend: (historyQ.data ?? []).map((p) => ({ date: p.date, total: p.total })),
        recommendations: (recsQ.data ?? []).map((r) => ({
          id: r.id,
          title: r.recommendationText,
          reason: r.reason ?? "",
          category: r.category ?? "",
          priority: r.priority ?? 0,
          completed: r.completed,
        })),
        topDriver: exp.topDriver ? toServerDriver(exp.topDriver) : null,
        topBlocker: exp.topBlocker ? toServerDriver(exp.topBlocker) : null,
        bestNextAction: exp.bestNextAction,
      };
    }

    // If the server returned an error, surface it via the demo shape so the
    // UI can display a retry prompt without showing a broken score.
    if (isError) {
      return demoShape(demo.score, demoTrend, demo.recommendations, { loading: false, error: true, retry, pendingProviderSwitch });
    }

    // Offline / demo fallback (same deterministic engine). When enabled but
    // still loading (first fetch in flight), forward loading:true so the UI
    // shows the "wird geladen" indicator.
    return demoShape(demo.score, demoTrend, demo.recommendations, { loading: isLoading, error: false, retry, pendingProviderSwitch });
  }, [
    enabled,
    explanationQ.data,
    explanationQ.isLoading,
    explanationQ.isError,
    explanationQ.refetch,
    historyQ.data,
    historyQ.isLoading,
    recsQ.data,
    recsQ.isLoading,
    connectionsQ.data,
    demo.score,
    demo.recommendations,
    demoTrend,
  ]);
}
