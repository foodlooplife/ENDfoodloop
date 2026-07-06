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
  wrappedPeriodLabel,
  type WrappedData,
  type WrappedPeriodKind,
} from "@workspace/wrapped";

export interface ServerWrapped {
  source: "server" | "none";
  loading: boolean;
  data: WrappedData | null;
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
 * Wrapped is server-authoritative only: it requires a signed-in user and a
 * persisted snapshot built by the backend from real history. There is no
 * offline/demo fallback — signed-out or no-data states surface `data: null`
 * so the screen can render a genuine empty state.
 *
 * Pass an explicit `periodKey` (e.g. from an email deep-link) to view a specific
 * past period; otherwise the current month/year is built and persisted.
 */
export function useServerWrapped(
  kind: WrappedPeriodKind,
  explicitPeriodKey?: string,
): ServerWrapped {
  const { isSignedIn } = useAuth();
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

  return useMemo<ServerWrapped>(() => {
    const server = byPeriod ? periodQ.data : currentQ.data;
    const loading = enabled && (byPeriod ? periodQ.isLoading : currentQ.isLoading);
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
    return { source: "none", loading, data: null };
  }, [
    enabled,
    byPeriod,
    currentQ.data,
    currentQ.isLoading,
    periodQ.data,
    periodQ.isLoading,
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
