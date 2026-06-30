import { useMemo } from "react";
import { useAuth } from "@clerk/expo";
import {
  useGetWrappedCurrent,
  useGetWrappedByPeriod,
  useListWrapped,
  getGetWrappedCurrentQueryKey,
  getGetWrappedByPeriodQueryKey,
  getListWrappedQueryKey,
} from "@workspace/api-client-react";
import {
  buildWrapped,
  currentPeriodKey,
  dateInPeriod,
  wrappedPeriodLabel,
  type WrappedData,
  type WrappedPeriodKind,
  type WrappedScorePoint,
} from "@workspace/wrapped";

import { useFoodLoop } from "@/context/FoodLoopContext";
import { buildScoreSeries } from "@/lib/scoreEngine";

export interface ServerWrapped {
  source: "server" | "demo";
  loading: boolean;
  data: WrappedData;
}

/** Orval coerces date-time fields to Date; normalise back to an ISO string. */
function toIso(v: Date | string | undefined): string | undefined {
  if (v instanceof Date) return v.toISOString();
  return v;
}

export interface WrappedListEntry {
  periodKind: WrappedPeriodKind;
  periodKey: string;
  periodLabel: string;
  headlineScore: number;
  generatedAt?: string;
}

/**
 * Maps the offline demo history + current pillar scores into the neutral
 * WrappedScorePoint shape. Daily totals come from the deterministic score
 * series; per-pillar daily values reuse the current Biological Score pillars
 * (the server path supplies genuine per-day pillar values). Deterministic.
 */
function demoPoints(
  history: { date: string }[],
  totals: { date: string; total: number }[],
  pillarScores: Record<"recover" | "move" | "fuel" | "mind", number>,
  kind: WrappedPeriodKind,
  periodKey: string,
): WrappedScorePoint[] {
  const totalByDate = new Map(totals.map((t) => [t.date, t.total]));
  return history
    .filter((d) => dateInPeriod(kind, periodKey, d.date))
    .map((d) => ({
      date: d.date,
      total: totalByDate.get(d.date) ?? 0,
      recover: pillarScores.recover,
      move: pillarScores.move,
      fuel: pillarScores.fuel,
      mind: pillarScores.mind,
    }))
    .filter((p) => p.total > 0);
}

/**
 * Source-agnostic Wrapped: backend-built + persisted snapshot when signed in,
 * otherwise the identical deterministic engine over the offline demo data.
 * Both paths use `@workspace/wrapped buildWrapped`, so numbers never drift.
 *
 * Pass an explicit `periodKey` (e.g. from an email deep-link) to view a specific
 * past period; otherwise the current month/year is built and persisted.
 */
export function useServerWrapped(
  kind: WrappedPeriodKind,
  explicitPeriodKey?: string,
): ServerWrapped {
  const { isSignedIn } = useAuth();
  const demo = useFoodLoop();
  const enabled = !!isSignedIn;
  const byPeriod = !!explicitPeriodKey;

  const currentQ = useGetWrappedCurrent(
    { kind },
    {
      query: {
        enabled: enabled && !byPeriod,
        queryKey: getGetWrappedCurrentQueryKey({ kind }),
      },
    },
  );
  const periodQ = useGetWrappedByPeriod(explicitPeriodKey ?? "", {
    query: {
      enabled: enabled && byPeriod,
      queryKey: getGetWrappedByPeriodQueryKey(explicitPeriodKey ?? ""),
    },
  });

  const periodKey = explicitPeriodKey ?? currentPeriodKey(kind);

  const demoData = useMemo<WrappedData>(() => {
    const totals = buildScoreSeries(demo.history, demo.history.length);
    const pillarScores = {
      recover: demo.score.pillars.recover.score,
      move: demo.score.pillars.move.score,
      fuel: demo.score.pillars.fuel.score,
      mind: demo.score.pillars.mind.score,
    };
    const points = demoPoints(demo.history, totals, pillarScores, kind, periodKey);
    return buildWrapped({
      periodKind: kind,
      periodKey,
      name: demo.profile.displayName,
      points,
      engagement: {
        challenges: demo.joinedChallenges.length,
        bookings: demo.bookings.length,
        buddies: demo.buddyConnections.length + demo.realBuddies.length,
        checkins: demo.challengeCheckins.length,
      },
    });
  }, [
    demo.history,
    demo.score,
    demo.profile.displayName,
    demo.joinedChallenges.length,
    demo.bookings.length,
    demo.buddyConnections.length,
    demo.realBuddies.length,
    demo.challengeCheckins.length,
    kind,
    periodKey,
  ]);

  return useMemo<ServerWrapped>(() => {
    const server = byPeriod ? periodQ.data : currentQ.data;
    const loading = byPeriod ? periodQ.isLoading : currentQ.isLoading;
    if (enabled && server) {
      return {
        source: "server",
        loading,
        // The server response is structurally the WrappedData deck (generatedAt
        // arrives as a Date via orval coercion — normalise to ISO string).
        data: {
          ...(server as unknown as WrappedData),
          generatedAt: toIso(server.generatedAt as Date | string | undefined),
        },
      };
    }
    return { source: "demo", loading: enabled ? loading : false, data: demoData };
  }, [
    enabled,
    byPeriod,
    currentQ.data,
    currentQ.isLoading,
    periodQ.data,
    periodQ.isLoading,
    demoData,
  ]);
}

/** Lists persisted Wrapped snapshots (server only); empty offline. */
export function useWrappedList(): {
  loading: boolean;
  entries: WrappedListEntry[];
} {
  const { isSignedIn } = useAuth();
  const enabled = !!isSignedIn;
  const listQ = useListWrapped({
    query: { enabled, queryKey: getListWrappedQueryKey() },
  });

  return useMemo(() => {
    const rows = enabled ? (listQ.data ?? []) : [];
    return {
      loading: enabled ? listQ.isLoading : false,
      entries: rows.map((r) => ({
        periodKind: r.periodKind as WrappedPeriodKind,
        periodKey: r.periodKey,
        periodLabel: r.periodLabel || wrappedPeriodLabel(r.periodKind as WrappedPeriodKind, r.periodKey),
        headlineScore: r.headlineScore,
        generatedAt: toIso(r.generatedAt as Date | string | undefined),
      })),
    };
  }, [enabled, listQ.data, listQ.isLoading]);
}
